import { randomBytes } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";

beforeAll(() => {
  process.env.ENCRYPTION_KEY = randomBytes(32).toString("base64");
});

describe("crypto (AES-256-GCM)", () => {
  it("cifra e decifra texto com IV aleatório", async () => {
    const { encrypt, decrypt } = await import("../src/lib/crypto");
    const a = encrypt("token-secreto-123");
    const b = encrypt("token-secreto-123");
    expect(a).not.toBe(b);
    expect(decrypt(a)).toBe("token-secreto-123");
    expect(decrypt(b)).toBe("token-secreto-123");
  });

  it("rejeita payload adulterado", async () => {
    const { encrypt, decrypt } = await import("../src/lib/crypto");
    const buf = Buffer.from(encrypt("segredo"), "base64");
    buf[buf.length - 1] ^= 0xff;
    expect(() => decrypt(buf.toString("base64"))).toThrow();
  });

  it("exige ENCRYPTION_KEY de 32 bytes", async () => {
    const prev = process.env.ENCRYPTION_KEY;
    process.env.ENCRYPTION_KEY = Buffer.from("curta").toString("base64");
    const { encrypt } = await import("../src/lib/crypto");
    expect(() => encrypt("x")).toThrow(/32 bytes/);
    process.env.ENCRYPTION_KEY = prev;
  });
});
