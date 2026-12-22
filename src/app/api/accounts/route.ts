import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { encrypt } from "@/lib/crypto";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const a = await db.socialAccount.findMany({ select: { id: true, provider: true, displayName: true, status: true, expiresAt: true }, orderBy: { createdAt: "asc" } });
  return NextResponse.json(a);
}

// Conta simulada (Dry-Run). Contas reais entram via /api/oauth/[provider]/start.
export async function POST(req: Request) {
  if (!env.mock) return NextResponse.json({ error: "Mock desativado; use o bot\u00e3o Conectar (OAuth)" }, { status: 501 });
  const { provider, displayName } = await req.json();
  if (!["YOUTUBE", "INSTAGRAM", "TIKTOK"].includes(provider)) return NextResponse.json({ error: "Provider inválido" }, { status: 400 });
  const name = String(displayName || `${provider} (mock)`).slice(0, 80);
  const acc = await db.socialAccount.create({
    data: { provider, externalId: `mock-${Date.now()}`, displayName: name, accessTokenEnc: encrypt("mock"), status: "ACTIVE" },
  });
  return NextResponse.json({ id: acc.id, provider, displayName: name }, { status: 201 });
}