import { beforeAll, describe, expect, it } from "vitest";
beforeAll(() => { process.env.SESSION_SECRET = "test-secret"; });

describe("tokens", () => {
  it("assina e verifica token de mídia", async () => {
    const { signMediaToken, verifyMediaToken } = await import("../src/lib/tokens");
    const t = signMediaToken("cabc", "ig", 60);
    expect(verifyMediaToken(t)).toEqual({ mediaId: "cabc", variant: "ig" });
    expect(verifyMediaToken(t.slice(0, -2) + "xx")).toBeNull();
    expect(verifyMediaToken(signMediaToken("cabc", "o", -10))).toBeNull();
  });
  it("valida state OAuth por provider", async () => {
    const { signState, verifyState } = await import("../src/lib/tokens");
    const s = signState("youtube");
    expect(verifyState(s, "youtube")).toBe(true);
    expect(verifyState(s, "tiktok")).toBe(false);
  });
  it("carrega o perfil no state OAuth e rejeita adulteração", async () => {
    const { signState, readState } = await import("../src/lib/tokens");
    const s = signState("instagram", "cws123");
    expect(readState(s, "instagram")).toEqual({ workspaceId: "cws123" });
    expect(readState(signState("instagram"), "instagram")).toEqual({ workspaceId: null });
    const i = s.lastIndexOf(".");
    const forged = s.slice(0, i).replace(/cws123$/, "outro") + s.slice(i);
    expect(readState(forged, "instagram")).toBeNull();
    expect(() => signState("instagram", "a.b")).toThrow();
  });
});