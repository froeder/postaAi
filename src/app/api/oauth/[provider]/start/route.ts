import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { SLUG, authorizeUrl, isConfigured } from "@/lib/oauth";
import { signState } from "@/lib/tokens";
import { WorkspaceError, resolveScope } from "@/lib/workspace";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: { provider: string } }) {
  const back = (msg: string) => NextResponse.redirect(`${env.appBaseUrl}/accounts?error=${encodeURIComponent(msg)}`);
  if (!SLUG[params.provider]) return NextResponse.json({ error: "Provider inválido" }, { status: 404 });
  if (!isConfigured(params.provider)) return back("Credenciais OAuth não configuradas no .env");
  let workspaceId: string | null;
  try {
    workspaceId = await resolveScope(req);
  } catch (e) {
    return back(e instanceof WorkspaceError ? e.message : "Perfil inválido");
  }
  if (!workspaceId) return back("Perfil não definido");
  return NextResponse.redirect(authorizeUrl(params.provider, signState(params.provider, workspaceId)));
}