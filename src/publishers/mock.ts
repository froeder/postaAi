import type { Publisher } from "./types";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const mockPublisher: Publisher = {
  async publish(ctx) {
    await ctx.log("info", `[MOCK] Iniciando publicação em ${ctx.target.provider}`, { title: ctx.target.title });
    await sleep(1000);
    await ctx.log("info", "[MOCK] Upload simulado concluído");
    await sleep(500);
    const id = `mock-${Date.now()}`;
    return { externalId: id, externalUrl: `https://example.com/mock/${ctx.target.provider.toLowerCase()}/${id}` };
  },
};