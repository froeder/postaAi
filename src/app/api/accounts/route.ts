import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { encrypt } from "@/lib/crypto";
import { WorkspaceError, resolveScope } from "@/lib/workspace";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PROVIDERS = ["YOUTUBE", "INSTAGRAM", "TIKTOK"] as const;
type ProviderT = (typeof PROVIDERS)[number];

function fail(e: unknown) {
  if (e instanceof WorkspaceError) return NextResponse.json({ error: e.message }, { status: e.status });
  return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
}

// Painel: contas do perfil ativo. Integração: todas (ou as do X-Workspace-Id informado).
export async function GET(req: Request) {
  try {
    const scope = await resolveScope(req);
    const a = await db.socialAccount.findMany({
      where: scope ? { workspaceId: scope } : undefined,
      select: { id: true, provider: true, displayName: true, status: true, expiresAt: true, workspaceId: true },
      orderBy: { createdAt: "asc" },
    });
    return NextResponse.json(a);
  } catch (e) {
    return fail(e);
  }
}

// Conta simulada (Dry-Run). Contas reais entram via /api/oauth/[provider]/start.
export async function POST(req: Request) {
  if (!env.mock) return NextResponse.json({ error: "Mock desativado; use o botão Conectar (OAuth)" }, { status: 501 });
  try {
    const scope = await resolveScope(req);
    if (!scope) throw new WorkspaceError("Perfil não definido");
    const body = (await req.json().catch(() => ({}))) as { provider?: unknown; displayName?: unknown };
    if (typeof body.provider !== "string" || !PROVIDERS.includes(body.provider as ProviderT)) return NextResponse.json({ error: "Provider inválido" }, { status: 400 });
    const provider = body.provider as ProviderT;
    const name = String(body.displayName || `${provider} (mock)`).slice(0, 80);
    const acc = await db.socialAccount.create({
      data: { provider, workspaceId: scope, externalId: `mock-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, displayName: name, accessTokenEnc: encrypt("mock"), status: "ACTIVE" },
    });
    return NextResponse.json({ id: acc.id, provider, displayName: name, workspaceId: scope }, { status: 201 });
  } catch (e) {
    return fail(e);
  }
}