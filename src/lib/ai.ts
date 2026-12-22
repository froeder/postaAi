import OpenAI from "openai";
import { z } from "zod";
import { getSettings } from "./settings";

export type OmniCfg = { baseUrl: string; apiKey: string; model: string };

function client(c: OmniCfg) {
  if (!c.baseUrl) throw new Error("OMNIROUTE_BASE_URL não configurada");
  return new OpenAI({ baseURL: c.baseUrl, apiKey: c.apiKey || "none", timeout: 60_000, maxRetries: 1 });
}

export async function testConnection(c: OmniCfg) {
  const cl = client(c);
  const t0 = Date.now();
  const list = await cl.models.list();
  const ids = list.data.map((m) => m.id);
  return { ms: Date.now() - t0, models: ids.slice(0, 50), modelFound: c.model ? ids.includes(c.model) : null };
}

export const suggestionSchema = z.object({
  youtube: z.object({
    title: z.string().default(""),
    description: z.string().default(""),
    tags: z.array(z.string()).default([]),
  }).default({}),
  instagram: z.object({
    caption: z.string().default(""),
    hashtags: z.array(z.string()).default([]),
  }).default({}),
  tiktok: z.object({
    caption: z.string().default(""),
    hashtags: z.array(z.string()).default([]),
  }).default({}),
});
export type Suggestions = z.infer<typeof suggestionSchema>;

const SYSTEM = `Você é um social media especialista em vídeos curtos. Responda SOMENTE com um objeto JSON válido (sem markdown, sem texto extra), no formato:
{"youtube":{"title":string (<=100 chars, SEO, chamativo),"description":string,"tags":string[]},
"instagram":{"caption":string,"hashtags":string[]},
"tiktok":{"caption":string (curta, com gancho),"hashtags":string[]}}
Hashtags sem o caractere '#'. Escreva no idioma do tema informado.`;

function extractJson(s: string): unknown {
  let t = s.replace(/<think>[\s\S]*?<\/think>/gi, "").replace(/```(?:json)?/gi, "").trim();
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a < 0 || b < a) throw new Error("A IA não retornou JSON");
  t = t.slice(a, b + 1);
  return JSON.parse(t);
}

export async function generateTexts(input: { topic: string; tone?: string }): Promise<Suggestions> {
  const s = await getSettings();
  if (!s.omnirouteModel) throw new Error("Modelo do OmniRoute não configurado (Configurações)");
  const cl = client({ baseUrl: s.omnirouteBaseUrl, apiKey: s.omnirouteApiKey, model: s.omnirouteModel });
  const user = `Tema/roteiro do vídeo:\n${input.topic}\n\nTom de voz: ${input.tone?.trim() || "natural e envolvente"}`;
  const res = await cl.chat.completions.create({
    model: s.omnirouteModel,
    temperature: 0.8,
    messages: [{ role: "system", content: SYSTEM }, { role: "user", content: user }],
  });
  const content = res.choices[0]?.message?.content ?? "";
  return suggestionSchema.parse(extractJson(content));
}
