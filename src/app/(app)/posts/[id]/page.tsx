import { notFound } from "next/navigation";
import PostForm, { type PostInit } from "@/components/PostForm";
import PostLogs from "@/components/PostLogs";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { ser } from "@/lib/serialize";
import { getActiveWorkspace } from "@/lib/workspace";
export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: { id: string } }) {
  const p = await db.post.findUnique({ where: { id: params.id }, include: { media: true, targets: { include: { account: true, logs: { orderBy: { createdAt: "asc" }, take: 200 } } } } });
  if (!p) notFound();
  const [active, ws] = await Promise.all([getActiveWorkspace(), db.workspace.findUnique({ where: { id: p.workspaceId }, select: { name: true } })]);
  const editable = p.status === "DRAFT" || p.status === "SCHEDULED" || p.status === "FAILED" || p.status === "PARTIAL";
  const init: PostInit = ser({
    id: p.id,
    media: { id: p.media.id, originalName: p.media.originalName, mime: p.media.mime, durationSec: p.media.durationSec },
    baseTitle: p.baseTitle, baseDescription: p.baseDescription,
    mode: p.status === "DRAFT" ? "draft" : "schedule",
    scheduledAt: p.scheduledAt?.toISOString() ?? null, timezone: p.timezone,
    targets: Object.fromEntries(p.targets.map((t) => [t.accountId, { title: t.title, description: t.description, tags: t.tags.join(", ") }])),
  });
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{editable ? "Editar post" : "Post"}</h1>
      {active.id !== p.workspaceId && <p className="rounded border border-amber-700 bg-amber-950/40 p-2 text-sm text-amber-300">Este post pertence ao perfil &quot;{ws?.name ?? p.workspaceId}&quot; (perfil ativo: &quot;{active.name}&quot;).</p>}
      <PostLogs postId={p.id} targets={ser(p.targets.map((t) => ({ id: t.id, provider: t.provider, account: t.account.displayName, status: t.status, lastError: t.lastError, externalUrl: t.externalUrl, logs: t.logs.map((l) => ({ id: l.id, level: l.level, message: l.message, createdAt: l.createdAt.toISOString() })) })))} />
      {editable && <PostForm init={init} tz={env.timezone} workspaceId={p.workspaceId} />}
    </div>
  );
}