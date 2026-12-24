// Acesso por token para outros serviços (ex.: twitch-shorts). Roda também no middleware (edge): só Web APIs aqui.
const MIN_TOKEN = 32;

// Só o necessário para agendar/publicar. Configurações, OAuth e tokens das contas ficam de fora.
const ALLOWED: [method: string, path: RegExp][] = [
  ["GET", /^\/api\/accounts$/],
  ["GET", /^\/api\/workspaces$/],
  ["POST", /^\/api\/media\/upload$/],
  ["GET", /^\/api\/posts$/],
  ["POST", /^\/api\/posts$/],
  ["GET", /^\/api\/posts\/[a-z0-9]+$/],
  ["PUT", /^\/api\/posts\/[a-z0-9]+$/],
  ["DELETE", /^\/api\/posts\/[a-z0-9]+$/],
  ["POST", /^\/api\/posts\/[a-z0-9]+\/retry$/],
];

async function digest(s: string) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
}

export async function integrationAllowed(method: string, path: string, authorization: string | null, token = process.env.INTEGRATION_TOKEN): Promise<boolean> {
  if (!token || token.length < MIN_TOKEN) return false; // sem token (ou token fraco) = integração desligada
  const sent = authorization?.match(/^Bearer (.+)$/)?.[1];
  if (!sent) return false;
  const [a, b] = await Promise.all([digest(sent), digest(token)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0 && ALLOWED.some(([m, re]) => m === method && re.test(path));
}
