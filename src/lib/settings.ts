import { db } from "./db";
import { env } from "./env";
import { decrypt, encrypt } from "./crypto";

export type AppSettings = {
  omnirouteBaseUrl: string;
  omnirouteModel: string;
  omnirouteApiKey: string; // decifrada (uso interno)
  timezone: string;
  cleanupDays: number; // 0 = desativado
};

async function getRaw(key: string): Promise<unknown> {
  const r = await db.setting.findUnique({ where: { key } });
  return r?.value;
}

export async function getSettings(): Promise<AppSettings> {
  const [url, model, key, tz, days] = await Promise.all(
    ["omniroute.baseUrl", "omniroute.model", "omniroute.apiKey", "timezone", "cleanupDays"].map(getRaw),
  );
  let apiKey = process.env.OMNIROUTE_API_KEY ?? "";
  if (typeof key === "string" && key) {
    try { apiKey = decrypt(key); } catch { /* chave inválida: usa env */ }
  }
  return {
    omnirouteBaseUrl: (typeof url === "string" && url) || process.env.OMNIROUTE_BASE_URL || "",
    omnirouteModel: (typeof model === "string" && model) || process.env.OMNIROUTE_MODEL || "",
    omnirouteApiKey: apiKey,
    timezone: (typeof tz === "string" && tz) || env.timezone,
    cleanupDays: typeof days === "number" ? days : 0,
  };
}

export type SettingsPatch = Partial<{
  omnirouteBaseUrl: string; omnirouteModel: string; omnirouteApiKey: string; timezone: string; cleanupDays: number;
}>;

export async function saveSettings(p: SettingsPatch) {
  const set = (key: string, value: string | number) =>
    db.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
  const ops: Promise<unknown>[] = [];
  if (p.omnirouteBaseUrl !== undefined) ops.push(set("omniroute.baseUrl", p.omnirouteBaseUrl.trim()));
  if (p.omnirouteModel !== undefined) ops.push(set("omniroute.model", p.omnirouteModel.trim()));
  // apiKey vazia = manter a atual
  if (p.omnirouteApiKey) ops.push(set("omniroute.apiKey", encrypt(p.omnirouteApiKey.trim())));
  if (p.timezone !== undefined) ops.push(set("timezone", p.timezone.trim()));
  if (p.cleanupDays !== undefined) ops.push(set("cleanupDays", p.cleanupDays));
  await Promise.all(ops);
}
