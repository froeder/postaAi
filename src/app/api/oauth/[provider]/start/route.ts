import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { SLUG, authorizeUrl, isConfigured } from "@/lib/oauth";
import { signState } from "@/lib/tokens";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: { provider: string } }) {
  if (!SLUG[params.provider]) return NextResponse.json({ error: "Provider inválido" }, { status: 404 });
  if (!isConfigured(params.provider)) return NextResponse.redirect(`${env.appBaseUrl}/accounts?error=${encodeURIComponent("Credenciais OAuth não configuradas no .env")}`);
  return NextResponse.redirect(authorizeUrl(params.provider, signState(params.provider)));
}