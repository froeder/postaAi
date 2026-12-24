import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { SLUG, exchangeCode, saveAccount } from "@/lib/oauth";
import { readState } from "@/lib/tokens";
import { getActiveWorkspace } from "@/lib/workspace";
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
  const st = code && state ? readState(state, params.provider) : null;
  if (!code || !st) return back("error=" + encodeURIComponent("State OAuth inválido ou expirado"));
  try {
    // Perfil gravado no state no início do fluxo; se foi excluído nesse meio-tempo, cai no perfil ativo.
    const target = st.workspaceId ? await db.workspace.findUnique({ where: { id: st.workspaceId }, select: { id: true } }) : null;
    const workspaceId = target?.id ?? (await getActiveWorkspace()).id;
    const acc = await saveAccount(provider, await exchangeCode(params.provider, code.replace(/#_$/, "")), workspaceId);
    const q = new URLSearchParams({ connected: acc.displayName });
    if (acc.workspaceId !== workspaceId) q.set("note", `Essa conta já estava no perfil "${acc.workspace.name}" e continua lá (tokens renovados).`);
    return back(q.toString());
  } catch (e) {
    return back("error=" + encodeURIComponent((e as Error).message));
  }
}