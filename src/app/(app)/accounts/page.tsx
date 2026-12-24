import AccountsManager from "@/components/AccountsManager";
import WorkspacesManager from "@/components/WorkspacesManager";
import { env } from "@/lib/env";
import { isConfigured } from "@/lib/oauth";
import { getActiveWorkspace } from "@/lib/workspace";
export const dynamic = "force-dynamic";

export default async function Page() {
  const configured = { youtube: isConfigured("youtube"), instagram: isConfigured("instagram"), tiktok: isConfigured("tiktok") };
  const active = await getActiveWorkspace();
  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <h1 className="text-2xl font-semibold">Contas conectadas · <span className="text-indigo-300">{active.name}</span></h1>
        <AccountsManager mock={env.mock} configured={configured} callbackBase={env.appBaseUrl} activeWorkspaceId={active.id} />
      </section>
      <section id="perfis" className="space-y-4">
        <h2 className="text-xl font-semibold">Perfis</h2>
        <p className="text-sm text-slate-400">Cada perfil agrupa suas próprias redes (YouTube, Instagram, TikTok) e posts. Troque de perfil pelo seletor no topo.</p>
        <WorkspacesManager activeId={active.id} />
      </section>
    </div>
  );
}