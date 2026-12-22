import { NextResponse } from "next/server";
import { db } from "@/lib/db";
export const runtime = "nodejs";

export async function POST(_: Request, { params }: { params: { id: string } }) {
  const r = await db.postTarget.updateMany({
    where: { postId: params.id, status: "FAILED" },
    data: { status: "SCHEDULED", attempts: 0, nextAttemptAt: new Date(), lastError: null, lockedAt: null },
  });
  if (r.count) await db.post.update({ where: { id: params.id }, data: { status: "SCHEDULED", scheduledAt: new Date() } });
  return NextResponse.json({ retried: r.count });
}