import { NextResponse } from "next/server";
import { createId } from "@/lib/id";
import { db } from "@/lib/db";
import { saveUpload, probe, extractFrame } from "@/lib/media";
import { ser } from "@/lib/serialize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const id = createId();
  try {
    const f = await saveUpload(req, id);
    const isVideo = f.mime.startsWith("video/");
    const p = await probe(f.path);
    let thumbPath: string | null = null;
    if (isVideo) {
      const out = f.path.replace(/\.[^.]+$/, "") + ".thumb.jpg";
      if (await extractFrame(f.path, out, Math.min(1, (p.durationSec ?? 2) / 2))) thumbPath = out;
    }
    const media = await db.media.create({
      data: { id, path: f.path, originalName: f.originalName, mime: f.mime, size: BigInt(f.size), durationSec: p.durationSec, width: p.width, height: p.height, thumbPath },
    });
    return NextResponse.json(ser(media));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}