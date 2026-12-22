import { db } from "./db";
import { postSchema, type PostInput } from "./validation";

export async function buildData(input: PostInput) {
  const accounts = await db.socialAccount.findMany({ where: { id: { in: input.targets.map((t) => t.accountId) } } });
  const byId = new Map(accounts.map((a) => [a.id, a]));
  for (const t of input.targets) if (!byId.has(t.accountId)) throw new Error("Conta inválida");
  const status = (input.mode === "draft" ? "DRAFT" : "SCHEDULED") as "DRAFT" | "SCHEDULED";
  const scheduledAt = input.mode === "now" ? new Date() : input.mode === "schedule" ? new Date(input.scheduledAt!) : null;
  let customThumbPath: string | null = null;
  if (input.coverMediaId) customThumbPath = (await db.media.findUnique({ where: { id: input.coverMediaId } }))?.path ?? null;
  return {
    post: { mediaId: input.mediaId, baseTitle: input.baseTitle, baseDescription: input.baseDescription, scheduledAt, timezone: input.timezone, status, customThumbPath } as const,
    targets: input.targets.map((t) => ({
      accountId: t.accountId, provider: byId.get(t.accountId)!.provider, title: t.title || input.baseTitle,
      description: t.description || input.baseDescription, tags: t.tags, options: t.options as object, status,
      nextAttemptAt: scheduledAt,
    })),
  };
}

export function parse(body: unknown) { return postSchema.parse(body); }