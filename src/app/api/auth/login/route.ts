import { NextResponse } from "next/server";
import { timingSafeEqual, createHash } from "node:crypto";
import { env } from "@/lib/env";
import { createSession } from "@/lib/session";

const attempts = new Map<string, { n: number; t: number }>();

function eq(a: string, b: string) {
  const h = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(h(a), h(b));
}

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const a = attempts.get(ip);
  if (a && Date.now() - a.t < 15 * 60_000 && a.n >= 10) {
    return NextResponse.json({ error: "Muitas tentativas. Aguarde alguns minutos." }, { status: 429 });
  }

  const body = await req.json().catch(() => ({}));
  const okEmail = eq(String(body.email ?? "").toLowerCase(), env.adminEmail.toLowerCase());
  const okPass = eq(String(body.password ?? ""), env.adminPassword);
  if (!(okEmail && okPass)) {
    attempts.set(ip, { n: a && Date.now() - a.t < 15 * 60_000 ? a.n + 1 : 1, t: a?.t ?? Date.now() });
    return NextResponse.json({ error: "Credenciais inválidas" }, { status: 401 });
  }
  attempts.delete(ip);
  await createSession(env.adminEmail);
  return NextResponse.json({ ok: true });
}