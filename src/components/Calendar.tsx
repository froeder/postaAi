"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PROVIDERS, STATUS_COLOR, STATUS_LABEL, btn2 } from "./ui";

type P = {
  id: string; baseTitle: string; status: string; scheduledAt: string | null;
  targets: { id: string; provider: keyof typeof PROVIDERS; status: string }[];
};
const day = (d: Date) => d.toLocaleDateString("sv-SE");

export default function Calendar({ tz }: { tz: string }) {
  const router = useRouter();
  const [posts, setPosts] = useState<P[]>([]);
  const [view, setView] = useState<"list" | "month" | "week">("list");
  const [cur, setCur] = useState(() => new Date());

  const load = () => fetch("/api/posts").then((r) => r.json()).then(setPosts);
  useEffect(() => { load(); const i = setInterval(load, 15000); return () => clearInterval(i); }, []);

  const byDay = useMemo(() => {
    const m = new Map<string, P[]>();
    for (const p of posts) if (p.scheduledAt) {
      const k = new Date(p.scheduledAt).toLocaleDateString("sv-SE", { timeZone: tz });
      m.set(k, [...(m.get(k) ?? []), p]);
    }
    return m;
  }, [posts, tz]);

  async function del(id: string) {
    if (!confirm("Excluir este post?")) return;
    const r = await fetch(`/api/posts/${id}`, { method: "DELETE" });
    if (!r.ok) alert((await r.json()).error); else load();
  }
  async function retry(id: string) { await fetch(`/api/posts/${id}/retry`, { method: "POST" }); load(); router.refresh(); }

  const chip = (p: P) => (
    <Link key={p.id} href={`/posts/${p.id}`} className={`block truncate rounded px-1 py-0.5 text-xs ${STATUS_COLOR[p.status]}`} title={`${p.baseTitle} · ${STATUS_LABEL[p.status]}`}>
      {p.scheduledAt && new Date(p.scheduledAt).toLocaleTimeString("pt-BR", { timeZone: tz, hour: "2-digit", minute: "2-digit" })} {p.baseTitle}
    </Link>
  );

  let days: Date[] = [];
  if (view === "month") {
    const first = new Date(cur.getFullYear(), cur.getMonth(), 1);
    const start = new Date(first); start.setDate(1 - first.getDay());
    days = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  } else if (view === "week") {
    const start = new Date(cur); start.setDate(cur.getDate() - cur.getDay());
    days = Array.from({ length: 7 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  }
  const shift = (n: number) => { const d = new Date(cur); if (view === "month") d.setMonth(d.getMonth() + n); else d.setDate(d.getDate() + 7 * n); setCur(d); };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        {(["list", "month", "week"] as const).map((v) => (
          <button key={v} className={`${btn2} ${view === v ? "bg-slate-800" : ""}`} onClick={() => setView(v)}>{{ list: "Lista", month: "Mês", week: "Semana" }[v]}</button>
        ))}
        {view !== "list" && (<>
          <button className={btn2} onClick={() => shift(-1)}>‹</button>
          <span className="text-sm">{cur.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</span>
          <button className={btn2} onClick={() => shift(1)}>›</button>
        </>)}
        <Link href="/posts/new" className="ml-auto rounded bg-indigo-600 px-3 py-2 text-sm hover:bg-indigo-500">Novo vídeo</Link>
      </div>

      {view === "list" ? (
        <table className="w-full text-left text-sm">
          <thead className="text-slate-400"><tr><th className="p-2">Título</th><th>Quando</th><th>Redes</th><th>Status</th><th /></tr></thead>
          <tbody>
            {posts.length === 0 && <tr><td className="p-3 text-slate-400" colSpan={5}>Nenhum post.</td></tr>}
            {posts.map((p) => (
              <tr key={p.id} className="border-t border-slate-800">
                <td className="p-2"><Link className="underline" href={`/posts/${p.id}`}>{p.baseTitle}</Link></td>
                <td>{p.scheduledAt ? new Date(p.scheduledAt).toLocaleString("pt-BR", { timeZone: tz }) : "—"}</td>
                <td>
                  <div className="flex gap-1">{p.targets.map((t) => (
                    <span key={t.id} className={`rounded px-1.5 py-0.5 text-xs ${STATUS_COLOR[t.status]}`} title={STATUS_LABEL[t.status]}>{PROVIDERS[t.provider]}</span>
                  ))}</div>
                </td>
                <td><span className={`rounded px-2 py-0.5 text-xs ${STATUS_COLOR[p.status]}`}>{STATUS_LABEL[p.status]}</span></td>
                <td className="space-x-1 text-right">
                  {(p.status === "FAILED" || p.status === "PARTIAL") && <button className={btn2} onClick={() => retry(p.id)}>Tentar de novo</button>}
                  <button className={btn2} onClick={() => del(p.id)}>Excluir</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="grid grid-cols-7 gap-px rounded border border-slate-800 bg-slate-800 text-xs">
          {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((d) => <div key={d} className="bg-slate-900 p-1 text-center text-slate-400">{d}</div>)}
          {days.map((d) => (
            <div key={d.toISOString()} className={`bg-slate-950 p-1 ${view === "week" ? "min-h-48" : "min-h-24"} ${view === "month" && d.getMonth() !== cur.getMonth() ? "opacity-40" : ""}`}>
              <div className={`mb-1 ${day(d) === day(new Date()) ? "font-bold text-indigo-400" : "text-slate-400"}`}>{d.getDate()}</div>
              <div className="space-y-0.5">{(byDay.get(day(d)) ?? []).map(chip)}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}