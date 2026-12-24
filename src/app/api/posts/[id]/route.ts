import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { unlink } from "node:fs/promises";
import { db } from "@/lib/db";
import { buildData, parse } from "@/lib/posts";
import { ser } from "@/lib/serialize";
import { WorkspaceError } from "@/lib/workspace";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: { id: string } }) {
  const p = await db.post.findUnique({
    where: { id: params.id },
    include: { media: true, targets: { include: { account: { select: { displayName: true } }, logs: { orderBy: { createdAt: "asc" }, take: 200 } } } },
  });
  return p ? NextResponse.json(ser(p)) : NextResponse.json({ error: "Não encontrado" }, { status: 404 });
}

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  try {
    const cur = await db.post.findUnique({ where: { id: params.id } });
    if (!cur) return NextResponse.json({ error: "Não encontrado" }, { status: 404 });
    if (cur.status === "PROCESSING" || cur.status === "PUBLISHED") return NextResponse.json({ error: "Post não pode ser editado neste status" }, { status: 409 });
    // O post continua no perfil em que foi criado; contas de destino precisam ser desse perfil.
    const d = await buildData(parse(await req.json()), cur.workspaceId);
    const post = await db.$transaction(async (tx) => {
      await tx.postTarget.deleteMany({ where: { postId: params.id } });
      return tx.post.update({ where: { id: params.id }, data: { ...d.post, targets: { create: d.targets } }, include: { targets: true } });
    });
    return NextResponse.json(ser(post));
  } catch (e) {
    if (e instanceof WorkspaceError) return NextResponse.json({ error: e.message }, { status: e.status });
    const msg = e instanceof ZodError ? e.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") : (e as Error).message;
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function DELETE(_: Request, { params }: { params: { id: string } }) {
  const p = await db.post.findUnique({ where: { id: params.id } });
  if (!p) return NextResponse.json({ ok: true });
  if (p.status === "PROCESSING") return NextResponse.json({ error: "Em processamento" }, { status: 409 });
  await db.post.delete({ where: { id: params.id } });
  const others = await db.post.count({ where: { mediaId: p.mediaId } });
  if (!others) {
    const m = await db.media.findUnique({ where: { id: p.mediaId } });
    if (m) {
      for (const f of [m.path, m.thumbPath]) if (f) await unlink(f).catch(() => {});
      await db.media.delete({ where: { id: m.id } });
    }
  }
  return NextResponse.json({ ok: true });
}