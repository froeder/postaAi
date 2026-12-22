import { describe, expect, it } from "vitest";
import { backoffMs } from "../worker/runner";

describe("backoff", () => {
  it("cresce exponencialmente com teto de 1h", () => {
    expect(backoffMs(1)).toBe(60_000);
    expect(backoffMs(3)).toBe(240_000);
    expect(backoffMs(20)).toBe(3_600_000);
  });
});