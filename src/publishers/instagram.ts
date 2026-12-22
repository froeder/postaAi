import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { stat } from "node:fs/promises";
import { env } from "../lib/env";
import { signMediaToken, variantPath } from "../lib/tokens";
import { PermanentError, httpJson, type Publisher } from "./types";

const run = promisify(execFile);
const IG_GRAPH = "https://graph.instagram.com/v21.0";
const FB_GRAPH = "https://graph.facebook.com/v27.0";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function ensureMp4(media: { id: string; path: string; mime: string }): Promise<"o" | "ig"> {
  if (media.mime === "video/mp4") return "o";
  const out = variantPath(media.path, "ig");
  try { await stat(out); return "ig"; } catch {}
  await run("ffmpeg", ["-y", "-i", media.path, "-c:v", "libx264", "-preset", "fast", "-crf", "23", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", out], { maxBuffer: 1 << 24 });
  return "ig";
}

export const instagramPublisher: Publisher = {
  async publish(ctx) {
    const { target, media, account, accessToken: tk } = ctx;
    if (!env.appBaseUrl.startsWith("https://")) throw new PermanentError("APP_BASE_URL precisa ser HTTPS público para o Instagram baixar o vídeo");
    const isFb = (account.meta as Record<string, unknown> | null)?.api === "fb";
    const G = isFb ? FB_GRAPH : IG_GRAPH;
    const owner = isFb ? account.externalId : "me";
    const opts = (target.options ?? {}) as Record<string, any>;
    const variant = await ensureMp4(media);
    if (variant === "ig") await ctx.log("info", "Vídeo transcodificado para MP4/H.264");
    const videoUrl = `${env.appBaseUrl}/api/media/public/${signMediaToken(media.id, variant, 3 * 3600)}`;
    const tags = target.tags.map((t) => "#" + t.replace(/^#/, "").replace(/\s+/g, "")).join(" ");
    const caption = [target.description || target.title, tags].filter(Boolean).join("\n\n").slice(0, 2200);
    const form = new URLSearchParams({ media_type: "REELS", video_url: videoUrl, caption, share_to_feed: String(opts.shareToFeed ?? true), access_token: tk });
    const c = await httpJson<{ id: string }>(`${G}/${owner}/media`, { method: "POST", body: form });
    await ctx.log("info", "Container criado, aguardando processamento", { container: c.id });
    for (let i = 0; i < 120; i++) {
      await sleep(5000);
      const s = await httpJson<{ status_code: string; status?: string }>(`${G}/${c.id}?fields=status_code,status&access_token=${encodeURIComponent(tk)}`);
      if (s.status_code === "FINISHED") break;
      if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new PermanentError(`Instagram rejeitou o vídeo: ${s.status ?? s.status_code}`);
      if (i === 119) throw new Error("Timeout aguardando processamento do Instagram");
    }
    const p = await httpJson<{ id: string }>(`${G}/${owner}/media_publish`, { method: "POST", body: new URLSearchParams({ creation_id: c.id, access_token: tk }) });
    let url: string | undefined;
    try { url = (await httpJson<{ permalink?: string }>(`${G}/${p.id}?fields=permalink&access_token=${encodeURIComponent(tk)}`)).permalink; } catch {}
    return { externalId: p.id, externalUrl: url };
  },
};