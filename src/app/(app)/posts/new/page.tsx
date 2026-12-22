import PostForm from "@/components/PostForm";
import { getSettings } from "@/lib/settings";
export const dynamic = "force-dynamic";
export default async function Page() {
  const { timezone } = await getSettings();
  return <div className="space-y-4"><h1 className="text-2xl font-semibold">Novo vídeo</h1><PostForm tz={timezone} /></div>;
}