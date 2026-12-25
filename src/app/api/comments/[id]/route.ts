import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
export const runtime = "nodejs";

const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve"), reply: z.string().trim().min(1, "Escreva a resposta").max(1000) }),
  z.object({ action: z.literal("ignore") }),
  z.object({ action: z.literal("reopen") }),
]);

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: p.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  const d = p.data;
  // A condição de status impede mexer no que já saiu ou está saindo.
  const r = d.action === "approve"
    ? await db.igComment.updateMany({ where: { id: params.id, status: { in: ["PENDING", "FAILED"] } }, data: { status: "APPROVED", reply: d.reply, approvedAt: new Date(), attempts: 0, lastError: null } })
    : d.action === "ignore"
      ? await db.igComment.updateMany({ where: { id: params.id, status: { in: ["PENDING", "FAILED"] } }, data: { status: "IGNORED" } })
      : await db.igComment.updateMany({ where: { id: params.id, status: { in: ["APPROVED", "IGNORED"] } }, data: { status: "PENDING", approvedAt: null } });
  if (!r.count) return NextResponse.json({ error: "Esse comentário já mudou de situação. Atualize a página." }, { status: 409 });
  return NextResponse.json({ ok: true });
}
