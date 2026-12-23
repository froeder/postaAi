import { NextResponse } from "next/server";
import { z } from "zod";
import { suggestReplies } from "@/lib/ai";
import { getCommentSettings } from "@/lib/comments";
import { db } from "@/lib/db";
export const runtime = "nodejs";
export const maxDuration = 120;

const body = z.object({ hint: z.string().trim().max(1000).default("") });
const OPEN = { in: ["PENDING" as const, "FAILED" as const] };

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const p = body.safeParse(await req.json().catch(() => ({})));
  if (!p.success) return NextResponse.json({ error: "Dica muito longa" }, { status: 400 });
  const c = await db.igComment.findFirst({ where: { id: params.id, status: OPEN } });
  if (!c) return NextResponse.json({ error: "Esse comentário já mudou de situação. Atualize a página." }, { status: 409 });
  try {
    const [s] = await suggestReplies([{ ...c, hint: p.data.hint }], await getCommentSettings());
    if (!s?.reply) return NextResponse.json({ error: "A IA não teve certeza da resposta. Escreva a informação na dica e tente de novo." }, { status: 422 });
    await db.igComment.updateMany({ where: { id: c.id, status: OPEN }, data: { reply: s.reply, category: s.category } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: `IA: ${(e as Error).message}`.slice(0, 300) }, { status: 502 });
  }
}
