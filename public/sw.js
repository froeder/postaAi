// App instalável. Não guarda nada em cache: o app e os vídeos vêm sempre do servidor.
// Só mostra um aviso claro quando o servidor não responde.
const SEM_CONEXAO = `<!DOCTYPE html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>postaAi</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#020617;color:#f4f4f7;font:16px/1.5 system-ui,sans-serif;text-align:center">
<div style="padding:24px"><h1 style="font-size:20px">Sem conexão com o servidor</h1><p style="color:#9d9db0">Confira sua internet e se o servidor está no ar.</p>
<button onclick="location.reload()" style="background:#4f46e5;color:#fff;border:0;border-radius:8px;padding:12px 20px;font:inherit;font-weight:600">Tentar de novo</button></div></body></html>`;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  if (e.request.mode !== "navigate") return;
  e.respondWith(fetch(e.request).catch(() => new Response(SEM_CONEXAO, { headers: { "Content-Type": "text/html; charset=utf-8" } })));
});
