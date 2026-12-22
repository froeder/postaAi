import { unlink } from "node:fs/promises";
import { db } from "../src/lib/db";
import { getAccessToken } from "../src/lib/oauth";
import { getSettings } from "../src/lib/settings";
import { getPublisher } from "../src/publishers";
import { PermanentError } from "../src/publishers/types";

export const MAX_ATTEMPTS = 5;
const LOCK_TIMEOUT_MIN = 60;

export const backoffMs = (attempt: number) => Math.min(60_000 * 2 ** (attempt - 1), 60 * 60_000); // 1,2,4,8,16 min...

export async function recoverStale() {
  const r = await db.$executeRaw`UPDATE "PostTarget" SET status='SCHEDULED', "lockedAt"=NULL, "nextAttemptAt"=now()
    WHERE status='PROCESSING' AND "lockedAt" < now() - make_interval(mins => ${LOCK_TIMEOUT_MIN})`;
  if (r) console.log(`[worker] ${r} target(s) travados recuperados`);
}

async function claim(): Promise<string | null> {
  const rows = await db.$queryRaw<{ id: string }[]>`
    UPDATE "PostTarget" SET status='PROCESSING', "lockedAt"=now(), attempts=attempts+1, "updatedAt"=now()
    WHERE id = (SELECT id FROM "PostTarget" WHERE status='SCHEDULED' AND "nextAttemptAt" <= now()
                ORDER BY "nextAttemptAt" FOR UPDATE SKIP LOCKED LIMIT 1)
    RETURNING id`;
  return rows[0]?.id ?? null;
}

export async function refreshPostStatus(postId: string) {
  const ts = await db.postTarget.findMany({ where: { postId }, select: { status: true } });
  if (!ts.length) return;
  const has = (s: string) => ts.some((t) => t.status === s);
  const all = (s: string) => ts.every((t) => t.status === s);
  let status: "SCHEDULED" | "PROCESSING" | "PUBLISHED" | "FAILED" | "PARTIAL";
  if (has("PROCESSING")) status = "PROCESSING";
  else if (has("SCHEDULED")) status = "SCHEDULED";
  else if (all("PUBLISHED")) status = "PUBLISHED";
  else if (all("FAILED")) status = "FAILED";
  else status = "PARTIAL";
  await db.post.update({ where: { id: postId }, data: { status } });
}

async function process(id: string) {
  const target = await db.postTarget.findUniqueOrThrow({ where: { id }, include: { post: { include: { media: true } }, account: true } });
  const log = async (level: "info" | "warn" | "error", message: string, data?: unknown) => {
    await db.publishLog.create({ data: { targetId: id, level, message, data: data as object | undefined } });
  };
  await refreshPostStatus(target.postId);
  await log("info", `Tentativa ${target.attempts}/${MAX_ATTEMPTS} (${target.provider})`);
  try {
    if (target.post.media.purgedAt) throw new PermanentError("Vídeo foi removido da limpeza automática");
    const publisher = getPublisher(target.provider, target.account.externalId);
    let accessToken = await getAccessToken(target.accountId);
    const ctx = { target, post: target.post, media: target.post.media, account: target.account, accessToken, thumbPath: target.post.customThumbPath ?? target.post.media.thumbPath, log };
    let res;
    try { res = await publisher.publish(ctx); }
    catch (e) {
      if (!/HTTP 401|invalid_token|Invalid OAuth/i.test((e as Error).message)) throw e;
      await log("warn", "Token recusado; renovando e tentando novamente");
      accessToken = await getAccessToken(target.accountId, true);
      res = await publisher.publish({ ...ctx, accessToken });
    }
    await db.postTarget.update({ where: { id }, data: { status: "PUBLISHED", externalId: res.externalId, externalUrl: res.externalUrl ?? null, lastError: null, lockedAt: null } });
    await log("info", "Publicado com sucesso", res);
  } catch (e) {
    const msg = (e as Error).message;
    const permanent = e instanceof PermanentError || (e as any).permanent === true;
    const final = permanent || target.attempts >= MAX_ATTEMPTS;
    await db.postTarget.update({
      where: { id },
      data: final
        ? { status: "FAILED", lastError: msg, lockedAt: null }
        : { status: "SCHEDULED", lastError: msg, lockedAt: null, nextAttemptAt: new Date(Date.now() + backoffMs(target.attempts)) },
    });
    await log("error", final ? `Falhou definitivamente: ${msg}` : `Erro, nova tentativa em ${Math.round(backoffMs(target.attempts) / 60000)} min: ${msg}`);
  }
  await refreshPostStatus(target.postId);
}

/** Processa todos os targets vencidos. Retorna quantos foram tratados. */
export async function tick(): Promise<number> {
  let n = 0;
  for (;;) {
    const id = await claim();
    if (!id) break;
    n++;
    try { await process(id); } catch (e) { console.error("[worker] erro inesperado", id, e); }
  }
  return n;
}

export async function cleanupOldMedia() {
  const { cleanupDays } = await getSettings();
  if (cleanupDays <= 0) return;
  const cutoff = new Date(Date.now() - cleanupDays * 86400_000);
  const old = await db.media.findMany({
    where: { purgedAt: null, createdAt: { lt: cutoff }, posts: { every: { status: "PUBLISHED" } } },
    take: 50,
  });
  for (const m of old) {
    if (!(await db.post.count({ where: { mediaId: m.id } }))) continue;
    for (const f of [m.path, m.path.replace(/\.[^.]+$/, "") + ".ig.mp4"]) await unlink(f).catch(() => {});
    await db.media.update({ where: { id: m.id }, data: { purgedAt: new Date() } });
    console.log(`[worker] mídia ${m.id} removida (limpeza ${cleanupDays}d)`);
  }
}