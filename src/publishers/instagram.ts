import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { openAsBlob } from "node:fs";
import { rename } from "node:fs/promises";
import { env } from "../lib/env";
import { signMediaToken, variantPath } from "../lib/tokens";
import { PermanentError, httpJson, type PublishCtx, type Publisher } from "./types";

const run = promisify(execFile);
const IG_GRAPH = "https://graph.instagram.com/v21.0";
const FB_GRAPH = "https://graph.facebook.com/v27.0";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// A Meta aceita até 25 Mbps; a folga cobre picos que a média do arquivo não mostra.
const MAX_BITRATE = 18_000_000;

export type VideoInfo = { container: string; bitrate: number; vcodec: string; pixFmt: string; width: number; fps: number; acodec: string | null };

/** Motivo para converter antes de enviar, ou null se o arquivo já atende ao Reels. */
export function motivoConversao(v: VideoInfo): string | null {
  if (!/mp4|mov/.test(v.container)) return "não é MP4";
  if (v.vcodec !== "h264") return `codec ${v.vcodec}`;
  if (v.pixFmt !== "yuv420p") return `formato de cor ${v.pixFmt}`;
  if (v.bitrate > MAX_BITRATE) return `bitrate alto (${(v.bitrate / 1e6).toFixed(1)} Mbps)`;
  if (v.width > 1920) return `largura ${v.width}px`;
  if (v.fps > 60.5 || v.fps < 22.9) return `${v.fps.toFixed(0)} fps`;
  if (v.acodec && v.acodec !== "aac") return `áudio ${v.acodec}`;
  return null;
}

async function inspecionar(file: string): Promise<VideoInfo> {
  const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,codec_name,pix_fmt,width,avg_frame_rate:format=format_name,bit_rate", "-of", "json", file]);
  const j = JSON.parse(stdout);
  const v = j.streams.find((x: any) => x.codec_type === "video");
  if (!v) throw new PermanentError("O arquivo não tem vídeo");
  const [n, d] = String(v.avg_frame_rate).split("/").map(Number);
  return {
    container: j.format.format_name, bitrate: Number(j.format.bit_rate) || 0, vcodec: v.codec_name, pixFmt: v.pix_fmt,
    width: v.width, fps: n && d ? n / d : 30, acodec: j.streams.find((x: any) => x.codec_type === "audio")?.codec_name ?? null,
  };
}

/** Devolve o arquivo pronto para o Reels, convertendo só quando precisa. */
export async function prepararVideo(origem: string, log: PublishCtx["log"]): Promise<{ variant: "o" | "ig"; file: string }> {
  const info = await inspecionar(origem);
  const motivo = motivoConversao(info);
  if (!motivo) return { variant: "o", file: origem };
  const out = variantPath(origem, "ig");
  try { if (!motivoConversao(await inspecionar(out))) return { variant: "ig", file: out }; } catch {}
  await log("info", `Convertendo o vídeo para o Instagram: ${motivo}`);
  const vf = [info.width > 1080 ? "scale=1080:-2" : "scale=trunc(iw/2)*2:trunc(ih/2)*2"];
  if (info.fps > 60.5 || info.fps < 22.9) vf.push("fps=30");
  const tmp = out + ".tmp.mp4"; // só vira definitivo se o ffmpeg terminar
  await run("ffmpeg", ["-y", "-v", "error", "-i", origem, "-map", "0:v:0", "-map", "0:a:0?", "-vf", vf.join(","),
    "-c:v", "libx264", "-preset", "fast", "-crf", "20", "-maxrate", "12M", "-bufsize", "24M", "-profile:v", "high", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "128k", "-ar", "48000", "-ac", "2", "-movflags", "+faststart", tmp], { maxBuffer: 1 << 24 });
  await rename(tmp, out);
  return { variant: "ig", file: out };
}

/** Envia o arquivo direto para a Meta, sem ela precisar baixar do nosso servidor. */
async function enviarDireto(G: string, owner: string, campos: Record<string, string>, file: string, tk: string): Promise<string> {
  const c = await httpJson<{ id: string; uri?: string }>(`${G}/${owner}/media`, { method: "POST", body: new URLSearchParams({ ...campos, upload_type: "resumable" }) });
  if (!c.uri?.startsWith("https://rupload.facebook.com/")) throw new Error("a Meta não devolveu o endereço de envio");
  const corpo = await openAsBlob(file);
  const r = await httpJson<{ success?: boolean }>(c.uri, {
    method: "POST", body: corpo, signal: AbortSignal.timeout(20 * 60_000),
    headers: { Authorization: `OAuth ${tk}`, offset: "0", file_size: String(corpo.size) },
  });
  if (r.success === false) throw new Error("a Meta não confirmou o envio");
  return c.id;
}

export const instagramPublisher: Publisher = {
  async publish(ctx) {
    const { target, media, account, accessToken: tk } = ctx;
    const isFb = (account.meta as Record<string, unknown> | null)?.api === "fb";
    const G = isFb ? FB_GRAPH : IG_GRAPH;
    const owner = isFb ? account.externalId : "me";
    const opts = (target.options ?? {}) as Record<string, any>;
    const { variant, file } = await prepararVideo(media.path, ctx.log);
    const tags = target.tags.map((t) => "#" + t.replace(/^#/, "").replace(/\s+/g, "")).join(" ");
    const caption = [target.description || target.title, tags].filter(Boolean).join("\n\n").slice(0, 2200);
    const campos = { media_type: "REELS", caption, share_to_feed: String(opts.shareToFeed ?? true), access_token: tk };
    let c: { id: string };
    try {
      c = { id: await enviarDireto(G, owner, campos, file, tk) };
      await ctx.log("info", "Vídeo enviado direto para a Meta, aguardando processamento", { container: c.id });
    } catch (e) {
      if (!env.appBaseUrl.startsWith("https://")) throw e;
      await ctx.log("warn", `Envio direto falhou (${(e as Error).message}); a Meta vai baixar pelo link`);
      const videoUrl = `${env.appBaseUrl}/api/media/public/${signMediaToken(media.id, variant, 3 * 3600)}`;
      c = await httpJson<{ id: string }>(`${G}/${owner}/media`, { method: "POST", body: new URLSearchParams({ ...campos, video_url: videoUrl }) });
      await ctx.log("info", "Container criado, aguardando processamento", { container: c.id });
    }
    for (let i = 0; i < 120; i++) {
      await sleep(5000);
      const s = await httpJson<{ status_code: string; status?: string }>(`${G}/${c.id}?fields=status_code,status&access_token=${encodeURIComponent(tk)}`);
      if (s.status_code === "FINISHED") break;
      if (s.status_code === "ERROR" || s.status_code === "EXPIRED") {
        const msg = `Instagram rejeitou o vídeo: ${s.status ?? s.status_code}`;
        // 2207026 = formato não suportado: repetir não resolve. O resto pode ser instabilidade da Meta.
        throw /2207026/.test(msg) ? new PermanentError(msg) : new Error(msg);
      }
      if (i === 119) throw new Error("Timeout aguardando processamento do Instagram");
    }
    const p = await httpJson<{ id: string }>(`${G}/${owner}/media_publish`, { method: "POST", body: new URLSearchParams({ creation_id: c.id, access_token: tk }) });
    let url: string | undefined;
    try { url = (await httpJson<{ permalink?: string }>(`${G}/${p.id}?fields=permalink&access_token=${encodeURIComponent(tk)}`)).permalink; } catch {}
    return { externalId: p.id, externalUrl: url };
  },
};