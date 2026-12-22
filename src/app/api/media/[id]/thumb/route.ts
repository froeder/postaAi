import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { extractFrame } from "@/lib/media";
import { fileResponse } from "@/lib/stream";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const m = await db.media.findUnique({ where: { id: params.id } });
  if (!m) return new Response("Não encontrado", { status: 404 });
  const file = m.thumbPath ?? (m.mime.startsWith("image/") ? m.path : null);
  if (!file) return new Response("Sem capa", { status: 404 });
  return fileResponse(req, file, file.endsWith(".jpg") ? "image/jpeg" : m.mime);
}

// Seleciona frame do vídeo como capa: { t: segundos }
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const m = await db.media.findUnique({ where: { id: params.id } });
  if (!m || !m.mime.startsWith("video/")) return NextResponse.json({ error: "Vídeo não encontrado" }, { status: 404 });
  const { t } = await req.json().catch(() => ({ t: 0 }));
  const out = m.path.replace(/\.[^.]+$/, "") + ".thumb.jpg";
  if (!(await extractFrame(m.path, out, Number(t) || 0))) return NextResponse.json({ error: "Falha ao extrair frame (ffmpeg)" }, { status: 500 });
  await db.media.update({ where: { id: m.id }, data: { thumbPath: out } });
  return NextResponse.json({ ok: true });
}