import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { WS_COOKIE, clearActiveWorkspaceCookie, workspaceInput } from "@/lib/workspace";
import { cookies } from "next/headers";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const p = workspaceInput.partial().safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: p.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  const ws = await db.workspace.findUnique({ where: { id: params.id }, select: { id: true } });
  if (!ws) return NextResponse.json({ error: "Perfil não encontrado" }, { status: 404 });
  if (p.data.name) {
    const dup = await db.workspace.findFirst({ where: { id: { not: ws.id }, name: { equals: p.data.name, mode: "insensitive" } }, select: { id: true } });
    if (dup) return NextResponse.json({ error: "Já existe um perfil com esse nome" }, { status: 409 });
  }
  const u = await db.workspace.update({ where: { id: ws.id }, data: { name: p.data.name, color: p.data.color } });
  return NextResponse.json({ id: u.id, name: u.name, color: u.color });
}

/** Só exclui perfil vazio (sem contas e sem posts) e nunca o último. */
export async function DELETE(_: Request, { params }: { params: { id: string } }) {
  const ws = await db.workspace.findUnique({ where: { id: params.id }, include: { _count: { select: { accounts: true, posts: true } } } });
  if (!ws) return NextResponse.json({ ok: true });
  if ((await db.workspace.count()) <= 1) return NextResponse.json({ error: "Não é possível excluir o único perfil" }, { status: 409 });
  if (ws._count.accounts || ws._count.posts) {
    return NextResponse.json({ error: `Perfil possui ${ws._count.accounts} conta(s) e ${ws._count.posts} post(s). Mova ou remova antes de excluir.` }, { status: 409 });
  }
  try {
    await db.workspace.delete({ where: { id: ws.id } });
  } catch {
    // Corrida: conta/post criado entre a checagem e o delete (FK RESTRICT)
    return NextResponse.json({ error: "Perfil passou a ter contas ou posts; tente novamente" }, { status: 409 });
  }
  if (cookies().get(WS_COOKIE)?.value === ws.id) clearActiveWorkspaceCookie();
  return NextResponse.json({ ok: true });
}