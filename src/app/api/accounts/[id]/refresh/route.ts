import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getAccessToken } from "@/lib/oauth";
export const runtime = "nodejs";

export async function POST(_: Request, { params }: { params: { id: string } }) {
  try {
    await getAccessToken(params.id, true);
    const acc = await db.socialAccount.findUnique({
      where: { id: params.id },
      select: { id: true, status: true, expiresAt: true },
    });
    return NextResponse.json({ ok: true, account: acc });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message ?? String(e) }, { status: 400 });
  }
}
