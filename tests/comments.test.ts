import { describe, expect, it } from "vitest";
import { canAutoReply } from "../src/lib/comments";
import { isMine } from "../worker/comments";

describe("respostas automáticas", () => {
  it("só libera elogio com texto curto, sem link nem menção", () => {
    expect(canAutoReply("elogio", "Valeu demais!")).toBe(true);
    expect(canAutoReply("pergunta", "Valeu!")).toBe(false);
    expect(canAutoReply("elogio", "")).toBe(false);
    expect(canAutoReply("elogio", "veja https://x.y")).toBe(false);
    expect(canAutoReply("elogio", "fala com @fulano")).toBe(false);
  });
  it("reconhece os próprios comentários", () => {
    const a = { displayName: "@Joao.Live", externalId: "99" };
    expect(isMine(a, { username: "joao.live" })).toBe(true);
    expect(isMine(a, { from: { id: "99" } })).toBe(true);
    expect(isMine(a, { username: "ana" })).toBe(false);
    expect(isMine(a, {})).toBe(false);
  });
});
