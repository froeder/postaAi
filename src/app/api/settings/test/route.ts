import { NextResponse } from "next/server";
import { testConnection } from "@/lib/ai";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { baseUrl?: string; model?: string; apiKey?: string };
  const s = await getSettings();
  try {
    const r = await testConnection({
      baseUrl: b.baseUrl?.trim() || s.omnirouteBaseUrl,
      model: b.model?.trim() ?? s.omnirouteModel,
      apiKey: b.apiKey?.trim() || s.omnirouteApiKey,
    });
    return NextResponse.json({ ok: true, ...r });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : "Falha na conexão" });
  }
}
