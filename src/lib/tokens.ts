import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "./env";

const sig = (s: string) => createHmac("sha256", env.sessionSecret).update(s).digest("base64url");

function safeEq(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Token público assinado (HMAC) para o Instagram baixar o vídeo. */
export function signMediaToken(mediaId: string, variant: "o" | "ig", ttlSec: number): string {
  const body = `${mediaId}.${variant}.${Math.floor(Date.now() / 1000) + ttlSec}`;
  return `${body}.${sig(body)}`;
}

export function verifyMediaToken(token: string): { mediaId: string; variant: "o" | "ig" } | null {
  const i = token.lastIndexOf(".");
  if (i < 0) return null;
  const body = token.slice(0, i);
  if (!safeEq(sig(body), token.slice(i + 1))) return null;
  const [mediaId, variant, exp] = body.split(".");
  if (!mediaId || (variant !== "o" && variant !== "ig") || Number(exp) < Date.now() / 1000) return null;
  return { mediaId, variant };
}

/** Caminho da variante transcodificada (ex.: video.ig.mp4). */
export function variantPath(p: string, tag: string) { return p.replace(/\.[^.]+$/, "") + `.${tag}.mp4`; }

/** State OAuth assinado (anti-CSRF), válido por 10 min. */
export function signState(provider: string): string {
  const body = `${provider}.${Math.floor(Date.now() / 1000) + 600}.${Math.random().toString(36).slice(2)}`;
  return `${body}.${sig(body)}`;
}
export function verifyState(state: string, provider: string): boolean {
  const i = state.lastIndexOf(".");
  if (i < 0) return false;
  const body = state.slice(0, i);
  const [p, exp] = body.split(".");
  return safeEq(sig(body), state.slice(i + 1)) && p === provider && Number(exp) > Date.now() / 1000;
}