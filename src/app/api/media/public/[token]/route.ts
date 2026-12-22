import { db } from "@/lib/db";
import { fileResponse } from "@/lib/stream";
import { variantPath, verifyMediaToken } from "@/lib/tokens";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: { token: string } }) {
  const t = verifyMediaToken(params.token);
  if (!t) return new Response("Token inválido", { status: 403 });
  const m = await db.media.findUnique({ where: { id: t.mediaId } });
  if (!m || m.purgedAt) return new Response("Não encontrado", { status: 404 });
  return t.variant === "ig" ? fileResponse(req, variantPath(m.path, "ig"), "video/mp4") : fileResponse(req, m.path, m.mime);
}