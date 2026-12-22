import { NextResponse } from "next/server";
import { testAccountConnection } from "@/lib/oauth";
export const runtime = "nodejs";

export async function POST(_: Request, { params }: { params: { id: string } }) {
  try {
    return NextResponse.json(await testAccountConnection(params.id));
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message ?? String(e) }, { status: 400 });
  }
}
