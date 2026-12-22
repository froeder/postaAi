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
});