import type { Media, Post, PostTarget, SocialAccount } from "@prisma/client";

export type PublishCtx = {
  target: PostTarget;
  post: Post;
  media: Media;
  account: SocialAccount;
  accessToken: string;
  thumbPath: string | null;
  log: (level: "info" | "warn" | "error", message: string, data?: unknown) => Promise<void>;
};
export type PublishResult = { externalId: string; externalUrl?: string };
export interface Publisher { publish(ctx: PublishCtx): Promise<PublishResult>; }

/** Erro sem sentido em tentar de novo (ex.: credencial revogada, arquivo removido). */
export class PermanentError extends Error {}

export async function httpJson<T = any>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init);
  const text = await r.text();
  let j: any; try { j = text ? JSON.parse(text) : {}; } catch { j = { raw: text }; }
  if (!r.ok) {
    const msg = j?.error?.message ?? j?.error_description ?? j?.error?.code ?? j?.error ?? text.slice(0, 300);
    const err = new Error(`HTTP ${r.status}: ${typeof msg === "string" ? msg : JSON.stringify(msg)}`);
    if (r.status === 400 || r.status === 401 || r.status === 403) (err as any).permanent = true;
    throw err;
  }
  return j as T;
}