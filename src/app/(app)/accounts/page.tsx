import AccountsManager from "@/components/AccountsManager";
import { env } from "@/lib/env";
export const dynamic = "force-dynamic";
export default function Page() {
  return <div className="space-y-4"><h1 className="text-2xl font-semibold">Contas conectadas</h1><AccountsManager mock={env.mock} /></div>;
}