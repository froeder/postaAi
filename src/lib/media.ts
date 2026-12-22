import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createWriteStream } from "node:fs";
import { mkdir, stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import busboy from "busboy";
import { env } from "./env";

const run = promisify(execFile);
const ALLOWED = /^(video\/(mp4|quicktime|webm|x-matroska)|image\/(jpeg|png|webp))$/;

export type Probe = { durationSec?: number; width?: number; height?: number };

export async function probe(file: string): Promise<Probe> {
  try {
    const { stdout } = await run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "json", file]);
    const j = JSON.parse(stdout);
    return { durationSec: j.format?.duration ? Number(j.format.duration) : undefined, width: j.streams?.[0]?.width, height: j.streams?.[0]?.height };
  } catch { return {}; }
}

export async function extractFrame(video: string, out: string, atSec: number) {
  try {
    await run("ffmpeg", ["-y", "-ss", String(Math.max(0, atSec)), "-i", video, "-frames:v", "1", "-vf", "scale=1280:-2", "-q:v", "3", out]);
    return true;
  } catch { return false; }
}

export async function saveUpload(req: Request, id: string): Promise<{ path: string; originalName: string; mime: string; size: number }> {
  if (!req.body) throw new Error("Corpo vazio");
  const dir = path.resolve(env.uploadDir);
  await mkdir(dir, { recursive: true });
  const bb = busboy({ headers: { "content-type": req.headers.get("content-type") ?? "" }, limits: { files: 1, fileSize: 5 * 1024 ** 3 } });
  let result: { path: string; originalName: string; mime: string } | null = null as { path: string; originalName: string; mime: string } | null;
  let writePromise: Promise<void> | null = null;
  let failure: Error | null = null;
  bb.on("file", (_n, file, info) => {
    if (!ALLOWED.test(info.mimeType)) { failure = new Error(`Formato não suportado: ${info.mimeType}`); file.resume(); return; }
    const ext = path.extname(info.filename ?? "").toLowerCase().replace(/[^.a-z0-9]/g, "") || ".bin";
    const dest: string = path.join(dir, `${id}${ext}`);
    result = { path: dest, originalName: info.filename ?? "arquivo", mime: info.mimeType };
    file.on("limit", () => { failure = new Error("Arquivo grande demais"); });
    writePromise = pipeline(file, createWriteStream(dest));
  });
  await pipeline(Readable.fromWeb(req.body as any), bb);
  if (writePromise) await writePromise;
  if (failure) throw failure;
  if (!result) throw new Error("Nenhum arquivo enviado");
  const r = result as { path: string; originalName: string; mime: string };
  return { ...r, size: (await stat(r.path)).size };
}