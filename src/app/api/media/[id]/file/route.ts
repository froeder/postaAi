import { db } from "@/lib/db";
import { fileResponse } from "@/lib/stream";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const m = await db.media.findUnique({ where: { id: params.id } });
  if (!m || m.purgedAt) return new Response("Não encontrado", { status: 404 });
  return fileResponse(req, m.path, m.mime, m.originalName);
}