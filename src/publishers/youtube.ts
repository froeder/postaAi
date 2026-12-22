import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { PermanentError, httpJson, type Publisher } from "./types";

export const youtubePublisher: Publisher = {
  async publish(ctx) {
    const { target, media, post, accessToken } = ctx;
    const opts = (target.options ?? {}) as Record<string, any>;
    const size = (await stat(media.path)).size;
    const short = (media.durationSec ?? 999) <= 180 && (media.height ?? 0) >= (media.width ?? 0);
    let description = target.description || "";
    if (short && !/#shorts/i.test(description)) description = `${description}\n\n#Shorts`.trim();
    const body = {
      snippet: { title: (target.title || post.baseTitle).slice(0, 100), description: description.slice(0, 5000), tags: target.tags, categoryId: String(opts.categoryId ?? "22") },
      status: { privacyStatus: opts.privacy ?? "public", selfDeclaredMadeForKids: !!opts.madeForKids, embeddable: true },
    };
    const init = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Length": String(size), "X-Upload-Content-Type": media.mime },
      body: JSON.stringify(body),
    });
    if (!init.ok) {
      const t = await init.text();
      const e = new Error(`YouTube init HTTP ${init.status}: ${t.slice(0, 300)}`);
      if ([400, 401, 403].includes(init.status) && !/quota/i.test(t)) throw new PermanentError(e.message);
      throw e;
    }
    const loc = init.headers.get("location");
    if (!loc) throw new Error("YouTube não retornou URL de upload");
    await ctx.log("info", `Enviando ${(size / 1048576).toFixed(1)} MB ao YouTube`);
    const up = await fetch(loc, {
      method: "PUT",
      headers: { "Content-Type": media.mime, "Content-Length": String(size) },
      body: Readable.toWeb(createReadStream(media.path)) as any,
      duplex: "half",
    } as RequestInit);
    const txt = await up.text();
    if (!up.ok) throw new Error(`YouTube upload HTTP ${up.status}: ${txt.slice(0, 300)}`);
    const id = JSON.parse(txt).id as string;
    await ctx.log("info", "Upload concluído", { id });
    if (ctx.thumbPath) {
      try {
        const img = await readFile(ctx.thumbPath);
        await httpJson(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${id}`, {
          method: "POST", headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "image/jpeg" }, body: img,
        });
      } catch (e) { await ctx.log("warn", `Capa não aplicada: ${(e as Error).message}`); }
    }
    return { externalId: id, externalUrl: short ? `https://youtube.com/shorts/${id}` : `https://youtu.be/${id}` };
  },
};