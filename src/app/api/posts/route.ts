import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { db } from "@/lib/db";
import { buildData, parse } from "@/lib/posts";
import { ser } from "@/lib/serialize";
import { WorkspaceError, resolveScope } from "@/lib/workspace";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(e: unknown) {
  if (e instanceof ZodError) return NextResponse.json({ error: e.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") }, { status: 400 });
  if (e instanceof WorkspaceError) return NextResponse.json({ error: e.message }, { status: e.status });
  return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
}

const validDate = (s: string | null) => (s && !Number.isNaN(Date.parse(s)) ? new Date(s) : null);

export async function GET(req: Request) {
  try {
    const scope = await resolveScope(req);
    const u = new URL(req.url);
    const from = validDate(u.searchParams.get("from")), to = validDate(u.searchParams.get("to"));
    const posts = await db.post.findMany({
      where: {
        ...(scope ? { workspaceId: scope } : {}),
        ...(from && to ? { OR: [{ scheduledAt: { gte: from, lt: to } }, { scheduledAt: null }] } : {}),
      },
      include: { targets: { include: { account: { select: { displayName: true } } } }, media: { select: { id: true, originalName: true } } },
      orderBy: [{ scheduledAt: "asc" }, { createdAt: "desc" }],
      take: 500,
    });
    return NextResponse.json(ser(posts));
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: Request) {
  try {
    const scope = await resolveScope(req);
    const d = await buildData(parse(await req.json()), scope);
    const post = await db.post.create({ data: { ...d.post, targets: { create: d.targets } }, include: { targets: true } });
    return NextResponse.json(ser(post), { status: 201 });
  } catch (e) {
    return fail(e);
  }
}