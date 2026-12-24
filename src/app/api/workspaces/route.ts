import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/session";
import { ensureDefaultWorkspace, getActiveWorkspace, setActiveWorkspaceCookie, workspaceInput } from "@/lib/workspace";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_WORKSPACES = 50;

export async function GET() {
  await ensureDefaultWorkspace();
  const [list, active] = await Promise.all([
    db.workspace.findMany({ orderBy: { createdAt: "asc" }, include: { _count: { select: { accounts: true, posts: true } } } }),
    getSession().then((s) => (s ? getActiveWorkspace() : null)),
  ]);
  return NextResponse.json({
    activeId: active?.id ?? null,
    workspaces: list.map((w) => ({ id: w.id, name: w.name, color: w.color, accounts: w._count.accounts, posts: w._count.posts })),
  });
}

/** Cria um perfil e já o torna ativo (igual "Adicionar conta" do Instagram). */
export async function POST(req: Request) {
  const p = workspaceInput.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: p.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  if ((await db.workspace.count()) >= MAX_WORKSPACES) return NextResponse.json({ error: `Limite de ${MAX_WORKSPACES} perfis atingido` }, { status: 409 });
  const dup = await db.workspace.findFirst({ where: { name: { equals: p.data.name, mode: "insensitive" } }, select: { id: true } });
  if (dup) return NextResponse.json({ error: "Já existe um perfil com esse nome" }, { status: 409 });
  const ws = await db.workspace.create({ data: { name: p.data.name, ...(p.data.color ? { color: p.data.color } : {}) } });
  setActiveWorkspaceCookie(ws.id);
  return NextResponse.json({ id: ws.id, name: ws.name, color: ws.color }, { status: 201 });
}