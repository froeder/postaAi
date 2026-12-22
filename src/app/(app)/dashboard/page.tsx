import Calendar from "@/components/Calendar";
import { env } from "@/lib/env";
export const dynamic = "force-dynamic";
export default function Dashboard() {
  return <div className="space-y-4"><h1 className="text-2xl font-semibold">Dashboard</h1><Calendar tz={env.timezone} /></div>;
}