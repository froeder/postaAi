import { describe, expect, it } from "vitest";
import { postSchema } from "../src/lib/validation";

describe("postSchema", () => {
  it("aceita rascunho sem redes e sem data", () => {
    const r = postSchema.safeParse({ mediaId: "m1", baseTitle: "Teste", mode: "draft", targets: [] });
    expect(r.success).toBe(true);
  });

  it("exige ao menos uma rede para publicar agora", () => {
    const r = postSchema.safeParse({ mediaId: "m1", baseTitle: "Teste", mode: "now", targets: [] });
    expect(r.success).toBe(false);
  });

  it("exige scheduledAt no modo schedule", () => {
    const r = postSchema.safeParse({
      mediaId: "m1",
      baseTitle: "Teste",
      mode: "schedule",
      targets: [{ accountId: "a1" }],
    });
    expect(r.success).toBe(false);
  });

  it("aceita agendamento válido", () => {
    const r = postSchema.safeParse({
      mediaId: "m1",
      baseTitle: "Teste",
      mode: "schedule",
      scheduledAt: "2026-12-25T15:00:00.000Z",
      targets: [{ accountId: "a1", title: "YT", tags: ["shorts"] }],
    });
    expect(r.success).toBe(true);
  });
});
