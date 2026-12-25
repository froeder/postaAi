import { NextResponse } from "next/server";
import { commentSettingsSchema, saveCommentSettings } from "@/lib/comments";
export const runtime = "nodejs";

export async function PUT(req: Request) {
  const p = commentSettingsSchema.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Confira os valores: busca de 1 a 24 horas e intervalo de 2 a 120 minutos" }, { status: 400 });
  await saveCommentSettings(p.data);
  return NextResponse.json({ ok: true });
}
