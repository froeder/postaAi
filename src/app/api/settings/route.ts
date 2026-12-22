import { NextResponse } from "next/server";
import { z } from "zod";
import { getSettings, saveSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

function isTz(tz: string) {
  try { new Intl.DateTimeFormat("en", { timeZone: tz }); return true; } catch { return false; }
}

const patch = z.object({
  omnirouteBaseUrl: z.string().url().or(z.literal("")).optional(),
  omnirouteModel: z.string().max(200).optional(),
  omnirouteApiKey: z.string().max(500).optional(),
  timezone: z.string().refine(isTz, "Fuso inválido").optional(),
  cleanupDays: z.number().int().min(0).max(3650).optional(),
});

export async function GET() {
  const { omnirouteApiKey, ...rest } = await getSettings();
  return NextResponse.json({ ...rest, hasApiKey: !!omnirouteApiKey });
}

export async function PUT(req: Request) {
  const p = patch.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: p.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  await saveSettings(p.data);
  return NextResponse.json({ ok: true });
}
