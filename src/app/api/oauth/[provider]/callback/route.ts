import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { SLUG, exchangeCode, saveAccount } from "@/lib/oauth";
import { verifyState } from "@/lib/tokens";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: { provider: string } }) {
  const back = (q: string) => NextResponse.redirect(`${env.appBaseUrl}/accounts?${q}`);
  const provider = SLUG[params.provider];
  if (!provider) return NextResponse.json({ error: "Provider inválido" }, { status: 404 });
  const u = new URL(req.url);
  const err = u.searchParams.get("error_description") ?? u.searchParams.get("error");
  if (err) return back(`error=${encodeURIComponent(err)}`);
  const code = u.searchParams.get("code");
  const state = u.searchParams.get("state");
  if (!code || !state || !verifyState(state, params.provider)) return back("error=" + encodeURIComponent("State OAuth inválido ou expirado"));
  try {
    const acc = await saveAccount(provider, await exchangeCode(params.provider, code.replace(/#_$/, "")));
    return back(`connected=${encodeURIComponent(acc.displayName)}`);
  } catch (e) {
    return back("error=" + encodeURIComponent((e as Error).message));
  }
}