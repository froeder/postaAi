import AccountsManager from "@/components/AccountsManager";
import { env } from "@/lib/env";
import { isConfigured } from "@/lib/oauth";
export const dynamic = "force-dynamic";
export default function Page() {
  const configured = { youtube: isConfigured("youtube"), instagram: isConfigured("instagram"), tiktok: isConfigured("tiktok") };
  return <div className="space-y-4"><h1 className="text-2xl font-semibold">Contas conectadas</h1><AccountsManager mock={env.mock} configured={configured} callbackBase={env.appBaseUrl} /></div>;
}