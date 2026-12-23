import { NextResponse } from "next/server";
import { getCommentSettings, getCommentState } from "@/lib/comments";
import { db } from "@/lib/db";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const [settings, state, open, done] = await Promise.all([
    getCommentSettings(), getCommentState(),
    db.igComment.findMany({ where: { status: { in: ["PENDING", "FAILED", "APPROVED", "SENDING"] } }, orderBy: { commentedAt: "desc" }, take: 300 }),
    db.igComment.findMany({ where: { status: { in: ["REPLIED", "IGNORED"] } }, orderBy: { updatedAt: "desc" }, take: 100 }),
  ]);
  return NextResponse.json({ settings, state, comments: [...open, ...done] });
}
