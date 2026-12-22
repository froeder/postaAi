import { NextResponse } from "next/server";
import { db } from "@/lib/db";
export const runtime = "nodejs";

export async function DELETE(_: Request, { params }: { params: { id: string } }) {
  const used = await db.postTarget.count({ where: { accountId: params.id, status: { in: ["SCHEDULED", "PROCESSING"] } } });
  if (used) return NextResponse.json({ error: "Conta possui posts agendados" }, { status: 409 });
  await db.postTarget.deleteMany({ where: { accountId: params.id } });
  await db.socialAccount.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}