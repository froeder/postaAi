import type { Workspace } from "@prisma/client";
import { cookies } from "next/headers";
import { z } from "zod";
import { db } from "./db";
import { env } from "./env";
import { getSession } from "./session";

export const WS_COOKIE = "rs_ws";
export const WS_HEADER = "x-workspace-id";
export const DEFAULT_WORKSPACE_ID = "default";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export const workspaceInput = z.object({
  name: z.string().trim().min(1, "Informe um nome").max(40, "Nome muito longo (máx. 40)"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Cor inválida").optional(),
});

export class WorkspaceError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

/** Perfil mais antigo; cria o "Principal" (id fixo, idempotente sob concorrência) se não houver nenhum. */
export async function ensureDefaultWorkspace(): Promise<Workspace> {
  const first = await db.workspace.findFirst({ orderBy: { createdAt: "asc" } });
  if (first) return first;
  return db.workspace.upsert({ where: { id: DEFAULT_WORKSPACE_ID }, create: { id: DEFAULT_WORKSPACE_ID, name: "Principal" }, update: {} });
}

export function listWorkspaces(): Promise<Workspace[]> {
  return db.workspace.findMany({ orderBy: { createdAt: "asc" } });
}

/** Perfil ativo da sessão (cookie). Cookie ausente/obsoleto cai no perfil padrão. */
export async function getActiveWorkspace(): Promise<Workspace> {
  const id = cookies().get(WS_COOKIE)?.value;
  if (id) {
    const ws = await db.workspace.findUnique({ where: { id } });
    if (ws) return ws;
  }
  return ensureDefaultWorkspace();
}

export function setActiveWorkspaceCookie(id: string) {
  cookies().set(WS_COOKIE, id, { httpOnly: true, sameSite: "lax", secure: env.secureCookie, path: "/", maxAge: COOKIE_MAX_AGE });
}

export function clearActiveWorkspaceCookie() {
  cookies().delete(WS_COOKIE);
}

async function requireWorkspace(id: string): Promise<string> {
  const ws = await db.workspace.findUnique({ where: { id }, select: { id: true } });
  if (!ws) throw new WorkspaceError("Perfil não encontrado", 404);
  return ws.id;
}

/**
 * Escopo de leitura/escrita da requisição:
 * - `?workspaceId=` ou header `X-Workspace-Id` explícitos têm prioridade (validados);
 * - sessão do painel → perfil ativo;
 * - integração por token sem header → `null` (sem filtro, compatível com clientes antigos).
 */
export async function resolveScope(req: Request): Promise<string | null> {
  const explicit = new URL(req.url).searchParams.get("workspaceId") ?? req.headers.get(WS_HEADER);
  if (explicit) return requireWorkspace(explicit.trim());
  if (await getSession()) return (await getActiveWorkspace()).id;
  return null;
}
