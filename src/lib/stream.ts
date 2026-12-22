import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";

export async function fileResponse(req: Request, file: string, mime: string, name?: string) {
  let st;
  try { st = await stat(file); } catch { return new Response("Arquivo não encontrado", { status: 404 }); }
  const headers: Record<string, string> = { "Content-Type": mime, "Accept-Ranges": "bytes" };
  if (name) headers["Content-Disposition"] = `inline; filename="${encodeURIComponent(name)}"`;
  const range = req.headers.get("range")?.match(/bytes=(\d*)-(\d*)/);
  if (range) {
    const start = range[1] ? parseInt(range[1]) : 0;
    const end = range[2] ? Math.min(parseInt(range[2]), st.size - 1) : st.size - 1;
    if (start > end || start >= st.size) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${st.size}` } });
    headers["Content-Range"] = `bytes ${start}-${end}/${st.size}`;
    headers["Content-Length"] = String(end - start + 1);
    return new Response(Readable.toWeb(createReadStream(file, { start, end })) as any, { status: 206, headers });
  }
  headers["Content-Length"] = String(st.size);
  return new Response(Readable.toWeb(createReadStream(file)) as any, { headers });
}