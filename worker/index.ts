import { db } from "../src/lib/db";
import { commentsTick, recoverSending } from "./comments";
import { cleanupOldMedia, recoverStale, tick } from "./runner";

const POLL_MS = 15_000;
let stopping = false;
let lastHourly = 0;

async function loop() {
  console.log("[worker] ReelScheduler worker iniciado");
  await recoverSending().catch((e) => console.error("[comentarios]", e));
  while (!stopping) {
    try {
      if (Date.now() - lastHourly > 3600_000) {
        lastHourly = Date.now();
        await recoverStale();
        await cleanupOldMedia();
      }
      const n = await tick();
      if (n) console.log(`[worker] ${n} publicação(ões) processada(s)`);
    } catch (e) { console.error("[worker] erro no ciclo", e); }
    try { await commentsTick(); } catch (e) { console.error("[comentarios] erro no ciclo", e); }
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
  await db.$disconnect();
}

for (const s of ["SIGTERM", "SIGINT"]) process.on(s, () => { stopping = true; setTimeout(() => process.exit(0), 3000); });
loop();