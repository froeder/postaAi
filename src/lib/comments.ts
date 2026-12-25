import { z } from "zod";
import { db } from "./db";

export const DEFAULT_TONE = "Natural e simpático, nem muito formal nem muito informal. Português do Brasil do dia a dia, sem gíria forçada e sem linguagem de empresa.";

export const commentSettingsSchema = z.object({
  enabled: z.boolean(),
  autoPraise: z.boolean(),
  syncHours: z.number().int().min(1).max(24),
  gapMinutes: z.number().int().min(2).max(120),
  tone: z.string().trim().max(1000),
  context: z.string().trim().max(6000).default(""),
});
export type CommentSettings = z.infer<typeof commentSettingsSchema>;
const DEFAULTS: CommentSettings = { enabled: false, autoPraise: false, syncHours: 2, gapMinutes: 5, tone: DEFAULT_TONE, context: "" };

/** Controle do worker: horários em ms (epoch). */
export type CommentState = { lastSync: number; lastSend: number; syncRequested: number; error: string | null; warning: string | null };
const STATE0: CommentState = { lastSync: 0, lastSend: 0, syncRequested: 0, error: null, warning: null };

async function read<T extends object>(key: string, base: T): Promise<T> {
  const v = (await db.setting.findUnique({ where: { key } }))?.value;
  return { ...base, ...(v && typeof v === "object" && !Array.isArray(v) ? v : {}) } as T;
}
const write = (key: string, value: object) => db.setting.upsert({ where: { key }, create: { key, value }, update: { value } });

export const getCommentSettings = () => read("comments.config", DEFAULTS);
export const saveCommentSettings = (s: CommentSettings) => write("comments.config", { ...s, tone: s.tone || DEFAULT_TONE });

// O pedido de "buscar agora" vem do app e o resto vem do worker: chaves separadas, para um não apagar o outro.
export async function getCommentState(): Promise<CommentState> {
  const [st, rq] = await Promise.all([read("comments.state", STATE0), read("comments.request", { at: 0 })]);
  return { ...st, syncRequested: rq.at };
}
export async function patchCommentState(p: Partial<Omit<CommentState, "syncRequested">>) {
  await write("comments.state", { ...(await read("comments.state", STATE0)), ...p });
}
export const requestSync = () => write("comments.request", { at: Date.now() });

/** Só vai sozinho o que é elogio e tem resposta curta, sem link nem menção. */
export function canAutoReply(category: string | null, reply: string) {
  return category === "elogio" && reply.length > 0 && reply.length <= 250 && !/https?:|www\.|@|\.com\b/i.test(reply);
}
