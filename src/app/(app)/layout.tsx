import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { db } from "@/lib/db";
import { getActiveWorkspace } from "@/lib/workspace";
import InstallApp from "@/components/InstallApp";
import LogoutButton from "@/components/LogoutButton";
import WorkspaceSwitcher from "@/components/WorkspaceSwitcher";

export const dynamic = "force-dynamic";

const links = [
  ["/dashboard", "Dashboard"],
  ["/posts/new", "Novo vídeo"],
  ["/comments", "Comentários"],
  ["/accounts", "Contas"],
  ["/settings", "Configurações"],
];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (!(await getSession())) redirect("/login");
  const active = await getActiveWorkspace();
  const list = await db.workspace.findMany({ orderBy: { createdAt: "asc" }, include: { _count: { select: { accounts: true } } } });
  const workspaces = list.map((w) => ({ id: w.id, name: w.name, color: w.color, accounts: w._count.accounts }));
  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-800 bg-slate-900/60">
        <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3">
          <span className="font-semibold">ReelScheduler</span>
          {links.map(([href, label]) => (
            <Link key={href} href={href} className="text-sm text-slate-300 hover:text-white">{label}</Link>
          ))}
          <span className="ml-auto flex items-center gap-4">
            <InstallApp />
            <WorkspaceSwitcher workspaces={workspaces} activeId={active.id} />
            <LogoutButton />
          </span>
        </nav>
      </header>
      <main className="mx-auto max-w-6xl p-4">{children}</main>
    </div>
  );
}