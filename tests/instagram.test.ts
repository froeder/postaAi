import { execFileSync } from "node:child_process";
import { mkdtempSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("../src/lib/env", () => ({ env: { appBaseUrl: "https://exemplo.test", sessionSecret: "x".repeat(40) } }));
import { instagramPublisher, prepararVideo } from "../src/publishers/instagram";
import { PermanentError } from "../src/publishers/types";

const dir = mkdtempSync(path.join(tmpdir(), "ig-"));
const leve = path.join(dir, "leve.mp4"), pesado = path.join(dir, "pesado.mp4");
const gerar = (out: string, src: string, extra: string[]) =>
  execFileSync("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", src, "-f", "lavfi", "-i", "sine", "-t", "2", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", ...extra, "-c:a", "aac", out]);

const log = vi.fn(async () => {});
const ctx = (p: string) => ({ target: { options: {}, tags: [], title: "t", description: "" }, media: { id: "m1", path: p, mime: "video/mp4" }, account: { externalId: "1", meta: null }, accessToken: "TK", log }) as any;
const resp = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status });

function meta(o: { rupload?: () => Response; status?: object } = {}) {
  const calls: { url: string; init?: any }[] = [];
  vi.stubGlobal("setTimeout", (f: () => void) => { queueMicrotask(f); return 0; });
  vi.stubGlobal("fetch", async (url: string, init?: any) => {
    calls.push({ url, init });
    if (url.startsWith("https://rupload")) return (o.rupload ?? (() => resp({ success: true })))();
    if (url.endsWith("/media_publish")) return resp({ id: "P" });
    if (url.endsWith("/media")) return resp(init.body.get("upload_type") ? { id: "C1", uri: "https://rupload.facebook.com/ig-api-upload/v/C1" } : { id: "C2" });
    if (url.includes("status_code")) return resp(o.status ?? { status_code: "FINISHED" });
    return resp({ permalink: "https://ig/p" });
  });
  return calls;
}

beforeAll(() => {
  gerar(leve, "testsrc=s=360x640:r=30", []);
  gerar(pesado, "nullsrc=s=720x1280:r=30,geq=random(1)*255:128:128", ["-crf", "10"]);
}, 60_000);
afterEach(() => { vi.unstubAllGlobals(); log.mockClear(); });

describe("instagram", () => {
  it("não converte vídeo que já serve", async () => {
    expect((await prepararVideo(leve, log)).variant).toBe("o");
  });
  it("converte bitrate alto para menos de 18 Mbps", async () => {
    expect(statSync(pesado).size * 8 / 2).toBeGreaterThan(25e6);
    const r = await prepararVideo(pesado, log);
    expect(r.variant).toBe("ig");
    expect(statSync(r.file).size * 8 / 2).toBeLessThan(18e6);
  }, 60_000);
  it("envia o arquivo direto, com tamanho certo", async () => {
    const calls = meta();
    expect(await instagramPublisher.publish(ctx(leve))).toEqual({ externalId: "P", externalUrl: "https://ig/p" });
    const up = calls.find((c) => c.url.startsWith("https://rupload"))!;
    expect(up.init.headers).toEqual({ Authorization: "OAuth TK", offset: "0", file_size: String(statSync(leve).size) });
    expect(up.init.body.size).toBe(statSync(leve).size);
    expect(calls.some((c) => c.init?.body?.get?.("video_url"))).toBe(false);
  });
  it("cai para o link se o envio direto falhar", async () => {
    const calls = meta({ rupload: () => resp({ error: "x" }, 400) });
    await instagramPublisher.publish(ctx(leve));
    expect(calls.some((c) => c.init?.body?.get?.("video_url")?.startsWith("https://exemplo.test/api/media/public/"))).toBe(true);
    expect(calls.find((c) => c.url.endsWith("/media_publish"))!.init.body.get("creation_id")).toBe("C2");
  });
  it("2207077 pode tentar de novo; 2207026 não", async () => {
    meta({ status: { status_code: "ERROR", status: "Error 2207077" } });
    await expect(instagramPublisher.publish(ctx(leve))).rejects.not.toBeInstanceOf(PermanentError);
    meta({ status: { status_code: "ERROR", status: "Error 2207026" } });
    await expect(instagramPublisher.publish(ctx(leve))).rejects.toBeInstanceOf(PermanentError);
  });
});
