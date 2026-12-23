import type { IgComment, SocialAccount } from "@prisma/client";
import { suggestReplies } from "../src/lib/ai";
import { canAutoReply, getCommentSettings, getCommentState, patchCommentState } from "../src/lib/comments";
import { db } from "../src/lib/db";
import { getAccessToken } from "../src/lib/oauth";
import { httpJson } from "../src/publishers/types";

const MAX_AGE_MS = 7 * 86400_000; // ao ligar pela primeira vez, não desenterra comentário antigo
const MAX_ATTEMPTS = 3;
const BATCH = 10;

type Reply = { username?: string; from?: { id?: string } };
type RawComment = { id: string; text?: string; timestamp: string; username?: string; from?: { id?: string; username?: string }; replies?: { data?: Reply[] } };
type RawMedia = { id: string; caption?: string; permalink?: string; comments_count?: number };

const isFb = (a: SocialAccount) => (a.meta as Record<string, unknown> | null)?.api === "fb";
const graph = (a: SocialAccount) => (isFb(a) ? "https://graph.facebook.com/v27.0" : "https://graph.instagram.com/v21.0");
const me = (a: SocialAccount) => a.displayName.replace(/^@/, "").toLowerCase();
const get = <T>(url: string, tk: string) => httpJson<T>(`${url}${url.includes("?") ? "&" : "?"}access_token=${encodeURIComponent(tk)}`, { signal: AbortSignal.timeout(30_000) });

export function isMine(a: Pick<SocialAccount, "displayName" | "externalId">, c: { username?: string; from?: { id?: string; username?: string } }) {
  const name = (c.username ?? c.from?.username ?? "").toLowerCase();
  return c.from?.id === a.externalId || (!!name && name === a.displayName.replace(/^@/, "").toLowerCase());
}

async function fetchAccount(a: SocialAccount): Promise<{ added: number; warning: string | null }> {
  const tk = await getAccessToken(a.id);
  const G = graph(a);
  const media = (await get<{ data?: RawMedia[] }>(`${G}/${isFb(a) ? a.externalId : "me"}/media?fields=id,caption,permalink,comments_count&limit=25`, tk)).data ?? [];
  const since = Date.now() - MAX_AGE_MS;
  let expected = 0, received = 0, added = 0;
  for (const m of media) {
    if (!m.comments_count) continue;
    expected += m.comments_count;
    const list = (await get<{ data?: RawComment[] }>(`${G}/${m.id}/comments?fields=id,text,timestamp,username,from,replies{username,from}&limit=50`, tk)).data ?? [];
    received += list.length;
    const fresh = list.filter((c) => c.text?.trim() && new Date(c.timestamp).getTime() > since
      && !isMine(a, c) && !(c.replies?.data ?? []).some((r) => isMine(a, r)));
    if (!fresh.length) continue;
    const r = await db.igComment.createMany({
      skipDuplicates: true,
      data: fresh.map((c) => ({
        accountId: a.id, externalId: c.id, mediaCaption: (m.caption ?? "").slice(0, 500), mediaUrl: m.permalink ?? null,
        username: c.username ?? c.from?.username ?? "", text: c.text!.trim(), commentedAt: new Date(c.timestamp),
      })),
    });
    added += r.count;
  }
  const warning = expected > 0 && received === 0
    ? `${a.displayName}: o Instagram diz que há ${expected} comentário(s), mas não entregou nenhum. O app da Meta pode precisar estar publicado (modo Ativo) ou ter acesso avançado à permissão de comentários.`
    : null;
  return { added, warning };
}

/** Pede sugestão à IA para o que ainda não foi analisado. */
async function suggestPending() {
  const { tone, context, autoPraise } = await getCommentSettings();
  for (;;) {
    const items = await db.igComment.findMany({ where: { status: "PENDING", category: null }, orderBy: { commentedAt: "asc" }, take: BATCH });
    if (!items.length) return;
    const out = await suggestReplies(items, { tone, context });
    for (let i = 0; i < items.length; i++) {
      const s = out[i] ?? { category: "serio" as const, reply: "" }; // a IA pulou: fica para a pessoa
      const auto = autoPraise && canAutoReply(s.category, s.reply);
      // só mexe se ainda está pendente e sem análise: a pessoa pode ter respondido ou ignorado enquanto a IA pensava
      await db.igComment.updateMany({
        where: { id: items[i].id, status: "PENDING", category: null },
        data: { category: s.category, reply: s.reply, status: s.category === "spam" ? "IGNORED" : auto ? "APPROVED" : "PENDING", approvedAt: auto ? new Date() : null },
      });
    }
  }
}

export async function syncComments() {
  const errors: string[] = [], warnings: string[] = [];
  const accounts = await db.socialAccount.findMany({ where: { provider: "INSTAGRAM", NOT: { externalId: { startsWith: "mock-" } } } });
  for (const a of accounts) {
    try {
      const r = await fetchAccount(a);
      if (r.warning) warnings.push(r.warning);
      if (r.added) console.log(`[comentarios] ${r.added} novo(s) em ${a.displayName}`);
    } catch (e) {
      errors.push(`${a.displayName}: ${(e as Error).message}`);
    }
  }
  if (!accounts.length) errors.push("Nenhuma conta do Instagram conectada.");
  try { await suggestPending(); } catch (e) { errors.push(`IA: ${(e as Error).message}`); }
  await patchCommentState({ error: errors.join(" · ").slice(0, 1000) || null, warning: warnings.join(" · ") || null });
}

/** Já existe resposta nossa neste comentário? Cobre resposta feita no app e queda no meio de um envio. */
async function alreadyReplied(a: SocialAccount, c: IgComment, tk: string) {
  const r = await get<{ data?: Reply[] }>(`${graph(a)}/${c.externalId}/replies?fields=username,from&limit=50`, tk);
  return (r.data ?? []).some((x) => isMine(a, x));
}

/** Envia no máximo uma resposta. Devolve false se a fila está vazia. */
export async function sendNext(): Promise<boolean> {
  const c = await db.igComment.findFirst({ where: { status: "APPROVED" }, orderBy: { approvedAt: "asc" }, include: { account: true } });
  if (!c) return false;
  const claimed = await db.igComment.updateMany({ where: { id: c.id, status: "APPROVED" }, data: { status: "SENDING", attempts: { increment: 1 } } });
  if (!claimed.count) return false; // a pessoa tirou da fila agora
  await patchCommentState({ lastSend: Date.now() }); // antes de enviar: erro também conta para o intervalo
  // o texto pode ter sido editado entre a leitura e a reserva
  const { reply } = await db.igComment.findUniqueOrThrow({ where: { id: c.id }, select: { reply: true } });
  try {
    const tk = await getAccessToken(c.accountId);
    if (!(await alreadyReplied(c.account, c, tk))) {
      await httpJson(`${graph(c.account)}/${c.externalId}/replies`, {
        method: "POST", body: new URLSearchParams({ message: reply, access_token: tk }), signal: AbortSignal.timeout(30_000),
      });
      console.log(`[comentarios] respondido ${c.externalId} (${me(c.account)})`);
    }
    await db.igComment.update({ where: { id: c.id }, data: { status: "REPLIED", repliedAt: new Date(), lastError: null } });
  } catch (e) {
    const final = (e as any).permanent === true || c.attempts + 1 >= MAX_ATTEMPTS;
    await db.igComment.update({ where: { id: c.id }, data: { status: final ? "FAILED" : "APPROVED", lastError: (e as Error).message.slice(0, 500) } });
  }
  return true;
}

/** Worker caiu no meio de um envio: volta para a fila (o envio confere antes se já respondeu). */
export async function recoverSending() {
  await db.igComment.updateMany({ where: { status: "SENDING" }, data: { status: "APPROVED" } });
}

export async function commentsTick(now = Date.now()) {
  const cfg = await getCommentSettings();
  if (!cfg.enabled) return;
  const st = await getCommentState();
  if (now - st.lastSync >= cfg.syncHours * 3600_000 || st.syncRequested > st.lastSync) {
    await patchCommentState({ lastSync: now }); // antes de buscar: se falhar, espera o próximo ciclo em vez de insistir
    await syncComments();
  }
  if (now - st.lastSend >= cfg.gapMinutes * 60_000) await sendNext();
}
