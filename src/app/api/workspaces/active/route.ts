import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { setActiveWorkspaceCookie } from "@/lib/workspace";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const body = z.object({ id: z.string().min(1).max(64) });

/** Troca o perfil ativo do painel. */
export async function POST(req: Request) {
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Perfil inválido" }, { status: 400 });
  const ws = await db.workspace.findUnique({ where: { id: p.data.id }, select: { id: true, name: true } });
  if (!ws) return NextResponse.json({ error: "Perfil não encontrado" }, { status: 404 });
  setActiveWorkspaceCookie(ws.id);
  return NextResponse.json({ ok: true, id: ws.id, name: ws.name });
}