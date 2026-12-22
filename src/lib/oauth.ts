import type { Provider } from "@prisma/client";
import { decrypt, encrypt } from "./crypto";
import { db } from "./db";
import { env } from "./env";

export const SLUG: Record<string, Provider> = { youtube: "YOUTUBE", instagram: "INSTAGRAM", tiktok: "TIKTOK" };
export const redirectUri = (slug: string) => `${env.appBaseUrl}/api/oauth/${slug}/callback`;

export type TokenSet = { accessToken: string; refreshToken?: string; expiresAt?: Date; scopes?: string; externalId: string; displayName: string; meta?: object };

async function json(r: Response) {
  const t = await r.text();
  let j: any; try { j = JSON.parse(t); } catch { j = { raw: t }; }
  if (!r.ok || j.error) throw new Error(`OAuth HTTP ${r.status}: ${(j.error_description ?? j.error?.message ?? j.error ?? t).toString().slice(0, 300)}`);
  return j;
}
const form = (o: Record<string, string>) => ({ method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(o) }) as RequestInit;
const inSec = (s?: number) => (s ? new Date(Date.now() + s * 1000) : undefined);

const GOOGLE_SCOPES = "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly";
const IG_SCOPES = "instagram_business_basic,instagram_business_content_publish";
const TT_SCOPES = "user.info.basic,video.publish,video.upload";

export function authorizeUrl(slug: string, state: string): string {
  const ru = redirectUri(slug);
  if (slug === "youtube") {
    const p = new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID ?? "", redirect_uri: ru, response_type: "code", scope: GOOGLE_SCOPES, access_type: "offline", prompt: "consent", include_granted_scopes: "true", state });
    return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
  }
  if (slug === "instagram") {
    const p = new URLSearchParams({ client_id: process.env.META_APP_ID ?? "", redirect_uri: ru, response_type: "code", scope: IG_SCOPES, state });
    return `https://www.instagram.com/oauth/authorize?${p}`;
  }
  const p = new URLSearchParams({ client_key: process.env.TIKTOK_CLIENT_KEY ?? "", redirect_uri: ru, response_type: "code", scope: TT_SCOPES, state });
  return `https://www.tiktok.com/v2/auth/authorize/?${p}`;
}

export function isConfigured(slug: string): boolean {
  if (slug === "youtube") return !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  if (slug === "instagram") return !!(process.env.META_APP_ID && process.env.META_APP_SECRET);
  return !!(process.env.TIKTOK_CLIENT_KEY && process.env.TIKTOK_CLIENT_SECRET);
}

export async function exchangeCode(slug: string, code: string): Promise<TokenSet> {
  const ru = redirectUri(slug);
  if (slug === "youtube") {
    const t = await json(await fetch("https://oauth2.googleapis.com/token", form({ code, client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, redirect_uri: ru, grant_type: "authorization_code" })));
    const ch = await json(await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", { headers: { Authorization: `Bearer ${t.access_token}` } }));
    const c = ch.items?.[0];
    if (!c) throw new Error("Nenhum canal do YouTube encontrado nesta conta Google");
    return { accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: inSec(t.expires_in), scopes: t.scope, externalId: c.id, displayName: c.snippet?.title ?? c.id };
  }
  if (slug === "instagram") {
    const s = await json(await fetch("https://api.instagram.com/oauth/access_token", form({ client_id: process.env.META_APP_ID!, client_secret: process.env.META_APP_SECRET!, grant_type: "authorization_code", redirect_uri: ru, code })));
    const l = await json(await fetch(`https://graph.instagram.com/access_token?${new URLSearchParams({ grant_type: "ig_exchange_token", client_secret: process.env.META_APP_SECRET!, access_token: s.access_token })}`));
    const me = await json(await fetch(`https://graph.instagram.com/v21.0/me?fields=user_id,username&access_token=${l.access_token}`));
    const id = String(me.user_id ?? s.user_id);
    return { accessToken: l.access_token, expiresAt: inSec(l.expires_in), scopes: IG_SCOPES, externalId: id, displayName: me.username ? `@${me.username}` : id };
  }
  const t = await json(await fetch("https://open.tiktokapis.com/v2/oauth/token/", form({ client_key: process.env.TIKTOK_CLIENT_KEY!, client_secret: process.env.TIKTOK_CLIENT_SECRET!, code, grant_type: "authorization_code", redirect_uri: ru })));
  let name = t.open_id as string;
  try {
    const u = await json(await fetch("https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name", { headers: { Authorization: `Bearer ${t.access_token}` } }));
    name = u.data?.user?.display_name ?? name;
  } catch {}
  return { accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: inSec(t.expires_in), scopes: t.scope, externalId: t.open_id, displayName: name, meta: { refreshExpiresIn: t.refresh_expires_in } };
}

async function refresh(provider: Provider, access: string, refreshTok: string | null): Promise<{ accessToken: string; refreshToken?: string; expiresAt?: Date }> {
  if (provider === "YOUTUBE") {
    if (!refreshTok) throw new Error("Sem refresh token; reconecte a conta");
    const t = await json(await fetch("https://oauth2.googleapis.com/token", form({ client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, refresh_token: refreshTok, grant_type: "refresh_token" })));
    return { accessToken: t.access_token, expiresAt: inSec(t.expires_in) };
  }
  if (provider === "INSTAGRAM") {
    const t = await json(await fetch(`https://graph.instagram.com/refresh_access_token?${new URLSearchParams({ grant_type: "ig_refresh_token", access_token: access })}`));
    return { accessToken: t.access_token, expiresAt: inSec(t.expires_in) };
  }
  if (!refreshTok) throw new Error("Sem refresh token; reconecte a conta");
  const t = await json(await fetch("https://open.tiktokapis.com/v2/oauth/token/", form({ client_key: process.env.TIKTOK_CLIENT_KEY!, client_secret: process.env.TIKTOK_CLIENT_SECRET!, grant_type: "refresh_token", refresh_token: refreshTok })));
  return { accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: inSec(t.expires_in) };
}

/** Retorna access token válido, renovando se estiver perto de expirar. */
export async function getAccessToken(accountId: string, force = false): Promise<string> {
  const a = await db.socialAccount.findUniqueOrThrow({ where: { id: accountId } });
  const access = decrypt(a.accessTokenEnc);
  if (a.externalId.startsWith("mock-")) return access;
  const margin = a.provider === "INSTAGRAM" ? 7 * 86400_000 : 5 * 60_000;
  if (!force && (!a.expiresAt || a.expiresAt.getTime() - Date.now() > margin)) return access;
  try {
    const n = await refresh(a.provider, access, a.refreshTokenEnc ? decrypt(a.refreshTokenEnc) : null);
    await db.socialAccount.update({
      where: { id: a.id },
      data: { accessTokenEnc: encrypt(n.accessToken), refreshTokenEnc: n.refreshToken ? encrypt(n.refreshToken) : undefined, expiresAt: n.expiresAt, status: "ACTIVE" },
    });
    return n.accessToken;
  } catch (e) {
    await db.socialAccount.update({ where: { id: a.id }, data: { status: "REAUTH_REQUIRED" } });
    // Instagram: token ainda pode valer mesmo sem renovar
    if (a.expiresAt && a.expiresAt.getTime() > Date.now()) return access;
    throw e;
  }
}

export async function saveAccount(provider: Provider, t: TokenSet) {
  const data = {
    displayName: t.displayName, accessTokenEnc: encrypt(t.accessToken), expiresAt: t.expiresAt ?? null,
    scopes: t.scopes ?? "", meta: (t.meta ?? undefined) as object | undefined, status: "ACTIVE",
  };
  const existing = await db.socialAccount.findUnique({ where: { provider_externalId: { provider, externalId: t.externalId } } });
  if (existing) {
    return db.socialAccount.update({ where: { id: existing.id }, data: { ...data, refreshTokenEnc: t.refreshToken ? encrypt(t.refreshToken) : undefined } });
  }
  return db.socialAccount.create({ data: { provider, externalId: t.externalId, ...data, refreshTokenEnc: t.refreshToken ? encrypt(t.refreshToken) : null } });
}

export async function testAccountConnection(accountId: string): Promise<{ ok: boolean; detail: string }> {
  const a = await db.socialAccount.findUniqueOrThrow({ where: { id: accountId } });
  if (a.externalId.startsWith("mock-")) return { ok: true, detail: "Conta simulada (mock)" };
  const token = await getAccessToken(accountId);
  if (a.provider === "YOUTUBE") {
    const ch = await json(await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", { headers: { Authorization: `Bearer ${token}` } }));
    const title = ch.items?.[0]?.snippet?.title;
    if (!title) throw new Error("Canal não encontrado");
    return { ok: true, detail: `Canal ativo: ${title}` };
  }
  if (a.provider === "INSTAGRAM") {
    const me = await json(await fetch(`https://graph.instagram.com/v21.0/me?fields=user_id,username&access_token=${token}`));
    return { ok: true, detail: `Conta ativa: @${me.username ?? me.user_id}` };
  }
  const u = await json(await fetch("https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name", { headers: { Authorization: `Bearer ${token}` } }));
  return { ok: true, detail: `Conta ativa: ${u.data?.user?.display_name ?? a.displayName}` };
}