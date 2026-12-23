import { NextResponse } from "next/server";
import { getCommentSettings, requestSync } from "@/lib/comments";
export const runtime = "nodejs";

export async function POST() {
  if (!(await getCommentSettings()).enabled) return NextResponse.json({ error: "Ligue as respostas antes de buscar" }, { status: 409 });
  await requestSync();
  return NextResponse.json({ ok: true });
}
