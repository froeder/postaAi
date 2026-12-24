import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PENDING = ["DRAFT", "SCHEDULED", "PROCESSING"] as const;
const patch = z.object({ workspaceId: z.string().min(1).max(64) });

/** Move a conta para outro perfil. Bloqueado se houver posts pendentes usando a conta (evita post com conta de outro perfil). */
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const p = patch.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Perfil de destino inválido" }, { status: 400 });
  const [acc, ws] = await Promise.all([
    db.socialAccount.findUnique({ where: { id: params.id }, select: { id: true, workspaceId: true } }),
    db.workspace.findUnique({ where: { id: p.data.workspaceId }, select: { id: true, name: true } }),
  ]);
  if (!acc) return NextResponse.json({ error: "Conta não encontrada" }, { status: 404 });
  if (!ws) return NextResponse.json({ error: "Perfil não encontrado" }, { status: 404 });
  if (acc.workspaceId === ws.id) return NextResponse.json({ ok: true, workspaceId: ws.id });
  const pending = await db.postTarget.count({ where: { accountId: acc.id, status: { in: [...PENDING] } } });
  if (pending) return NextResponse.json({ error: `Conta possui ${pending} post(s) em rascunho/agendado. Conclua ou remova antes de mover.` }, { status: 409 });
  await db.socialAccount.update({ where: { id: acc.id }, data: { workspaceId: ws.id } });
  return NextResponse.json({ ok: true, workspaceId: ws.id, workspaceName: ws.name });
}

export async function DELETE(_: Request, { params }: { params: { id: string } }) {
  const used = await db.postTarget.count({ where: { accountId: params.id, status: { in: ["SCHEDULED", "PROCESSING"] } } });
  if (used) return NextResponse.json({ error: "Conta possui posts agendados" }, { status: 409 });
  const exists = await db.socialAccount.findUnique({ where: { id: params.id }, select: { id: true } });
  if (!exists) return NextResponse.json({ ok: true });
  await db.$transaction([
    db.postTarget.deleteMany({ where: { accountId: params.id } }),
    db.socialAccount.delete({ where: { id: params.id } }),
  ]);
  return NextResponse.json({ ok: true });
}