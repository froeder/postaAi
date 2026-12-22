import { NextResponse } from "next/server";
import { z } from "zod";
import { generateTexts } from "@/lib/ai";

export const dynamic = "force-dynamic";
export const maxDuration = 90;

const body = z.object({ topic: z.string().min(3).max(8000), tone: z.string().max(200).optional() });

export async function POST(req: Request) {
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Informe o tema/roteiro (mín. 3 caracteres)" }, { status: 400 });
  try {
    return NextResponse.json(await generateTexts(p.data));
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Falha ao gerar textos" }, { status: 502 });
  }
}
