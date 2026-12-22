import { open, stat } from "node:fs/promises";
import { PermanentError, httpJson, type Publisher } from "./types";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MB = 1024 * 1024;

export const tiktokPublisher: Publisher = {
  async publish(ctx) {
    const { target, media, accessToken } = ctx;
    const o = (target.options ?? {}) as Record<string, any>;
    const size = (await stat(media.path)).size;
    const chunk = size <= 64 * MB ? size : 10 * MB;
    const total = Math.max(1, Math.floor(size / chunk));
    const tags = target.tags.map((t) => "#" + t.replace(/^#/, "").replace(/\s+/g, "")).join(" ");
    const title = [target.title || target.description, tags].filter(Boolean).join(" ").slice(0, 2200);
    const init = await httpJson<{ data: { publish_id: string; upload_url: string }; error?: { code: string; message: string } }>(
      "https://open.tiktokapis.com/v2/post/publish/video/init/",
      {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json; charset=UTF-8" },
        body: JSON.stringify({
          post_info: { title, privacy_level: o.privacy ?? "SELF_ONLY", disable_duet: !!o.disableDuet, disable_comment: !!o.disableComment, disable_stitch: !!o.disableStitch },
          source_info: { source: "FILE_UPLOAD", video_size: size, chunk_size: chunk, total_chunk_count: total },
        }),
      },
    );
    if (init.error && init.error.code !== "ok") throw new PermanentError(`TikTok: ${init.error.code} ${init.error.message}`);
    const { publish_id, upload_url } = init.data;
    await ctx.log("info", "Enviando ao TikTok", { publish_id, chunks: total });
    const fh = await open(media.path, "r");
    try {
      for (let i = 0; i < total; i++) {
        const start = i * chunk;
        const end = i === total - 1 ? size - 1 : start + chunk - 1;
        const buf = Buffer.alloc(end - start + 1);
        await fh.read(buf, 0, buf.length, start);
        const r = await fetch(upload_url, { method: "PUT", headers: { "Content-Type": media.mime, "Content-Length": String(buf.length), "Content-Range": `bytes ${start}-${end}/${size}` }, body: buf });
        if (!r.ok && r.status !== 206) throw new Error(`TikTok upload HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
      }
    } finally { await fh.close(); }
    for (let i = 0; i < 60; i++) {
      await sleep(5000);
      const s = await httpJson<{ data: { status: string; fail_reason?: string; publicaly_available_post_id?: string[] } }>(
        "https://open.tiktokapis.com/v2/post/publish/status/fetch/",
        { method: "POST", headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" }, body: JSON.stringify({ publish_id }) },
      );
      if (s.data.status === "PUBLISH_COMPLETE") return { externalId: s.data.publicaly_available_post_id?.[0] ?? publish_id };
      if (s.data.status === "FAILED") throw new PermanentError(`TikTok falhou: ${s.data.fail_reason ?? "desconhecido"}`);
    }
    throw new Error("Timeout aguardando publicação no TikTok");
  },
};