import { describe, expect, it } from "vitest";
import { integrationAllowed } from "../src/lib/integration";

const T = "t".repeat(40);
const ok = (m: string, p: string, h: string | null = `Bearer ${T}`, t: string | undefined = T) => integrationAllowed(m, p, h, t);

describe("integrationAllowed", () => {
  it("libera as rotas de publicação com o token certo", async () => {
    expect(await ok("GET", "/api/accounts")).toBe(true);
    expect(await ok("GET", "/api/workspaces")).toBe(true);
    expect(await ok("POST", "/api/media/upload")).toBe(true);
    expect(await ok("POST", "/api/posts")).toBe(true);
    expect(await ok("PUT", "/api/posts/cabc123")).toBe(true);
    expect(await ok("POST", "/api/posts/cabc123/retry")).toBe(true);
  });
  it("recusa token errado, ausente ou fraco", async () => {
    expect(await ok("GET", "/api/accounts", `Bearer ${T}x`)).toBe(false);
    expect(await ok("GET", "/api/accounts", null)).toBe(false);
    expect(await ok("GET", "/api/accounts", "Bearer ", "")).toBe(false);
    expect(await ok("GET", "/api/accounts", "Bearer curto", "curto")).toBe(false);
  });
  it("não libera configurações, OAuth nem exclusão de conta", async () => {
    expect(await ok("PUT", "/api/settings")).toBe(false);
    expect(await ok("GET", "/api/oauth/youtube/start")).toBe(false);
    expect(await ok("DELETE", "/api/accounts/cabc")).toBe(false);
    expect(await ok("POST", "/api/accounts")).toBe(false);
    expect(await ok("PATCH", "/api/accounts/cabc")).toBe(false);
    expect(await ok("POST", "/api/workspaces")).toBe(false);
    expect(await ok("POST", "/api/workspaces/active")).toBe(false);
    expect(await ok("DELETE", "/api/workspaces/cabc")).toBe(false);
    expect(await ok("GET", "/dashboard")).toBe(false);
  });
});
