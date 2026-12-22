import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { db } from "@/lib/db";
import { buildData, parse } from "@/lib/posts";
import { ser } from "@/lib/serialize";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const u = new URL(req.url);
  const from = u.searchParams.get("from"), to = u.searchParams.get("to");
  const posts = await db.post.findMany({
    where: from && to ? { OR: [{ scheduledAt: { gte: new Date(from), lt: new Date(to) } }, { scheduledAt: null }] } : undefined,
    include: { targets: { include: { account: { select: { displayName: true } } } }, media: { select: { id: true, originalName: true } } },
    orderBy: [{ scheduledAt: "asc" }, { createdAt: "desc" }],
    take: 500,
  });
  return NextResponse.json(ser(posts));
}

export async function POST(req: Request) {
  try {
    const d = await buildData(parse(await req.json()));
    const post = await db.post.create({ data: { ...d.post, targets: { create: d.targets } }, include: { targets: true } });
    return NextResponse.json(ser(post), { status: 201 });
  } catch (e) {
    const msg = e instanceof ZodError ? e.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") : (e as Error).message;
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}