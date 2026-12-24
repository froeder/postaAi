import { db } from "./db";
import { postSchema, type PostInput } from "./validation";
import { WorkspaceError, ensureDefaultWorkspace } from "./workspace";

/**
 * Monta os dados do post garantindo que todas as contas de destino pertençam a um único perfil.
 * - `workspaceId` definido: todas as contas precisam ser desse perfil.
 * - `workspaceId` nulo (integração sem header): o perfil é inferido das contas; rascunho sem contas vai para o padrão.
 */
export async function buildData(input: PostInput, workspaceId: string | null) {
  const ids = [...new Set(input.targets.map((t) => t.accountId))];
  if (ids.length !== input.targets.length) throw new WorkspaceError("Conta de destino duplicada");
  const accounts = ids.length ? await db.socialAccount.findMany({ where: { id: { in: ids } } }) : [];
  const byId = new Map(accounts.map((a) => [a.id, a]));
  for (const t of input.targets) if (!byId.has(t.accountId)) throw new WorkspaceError("Conta inválida");

  const owners = new Set(accounts.map((a) => a.workspaceId));
  let ws: string;
  if (workspaceId) {
    if (accounts.some((a) => a.workspaceId !== workspaceId)) throw new WorkspaceError("Conta de destino pertence a outro perfil");
    ws = workspaceId;
  } else if (owners.size > 1) {
    throw new WorkspaceError("As contas de destino pertencem a perfis diferentes; envie o header X-Workspace-Id");
  } else {
    ws = owners.values().next().value ?? (await ensureDefaultWorkspace()).id;
  }

  const media = await db.media.findUnique({ where: { id: input.mediaId }, select: { id: true } });
  if (!media) throw new WorkspaceError("Mídia não encontrada");

  const status = (input.mode === "draft" ? "DRAFT" : "SCHEDULED") as "DRAFT" | "SCHEDULED";
  const scheduledAt = input.mode === "now" ? new Date() : input.mode === "schedule" ? new Date(input.scheduledAt!) : null;
  let customThumbPath: string | null = null;
  if (input.coverMediaId) customThumbPath = (await db.media.findUnique({ where: { id: input.coverMediaId } }))?.path ?? null;
  return {
    workspaceId: ws,
    post: { workspaceId: ws, mediaId: input.mediaId, baseTitle: input.baseTitle, baseDescription: input.baseDescription, scheduledAt, timezone: input.timezone, status, customThumbPath } as const,
    targets: input.targets.map((t) => ({
      accountId: t.accountId, provider: byId.get(t.accountId)!.provider, title: t.title || input.baseTitle,
      description: t.description || input.baseDescription, tags: t.tags, options: t.options as object, status,
      nextAttemptAt: scheduledAt,
    })),
  };
}

export function parse(body: unknown) { return postSchema.parse(body); }