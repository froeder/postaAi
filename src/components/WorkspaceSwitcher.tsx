"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { btn, input } from "./ui";

export type WorkspaceItem = { id: string; name: string; color: string; accounts: number };

export function Avatar({ name, color, size = 28 }: { name: string; color: string; size?: number }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "?";
  return (
    <span className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white ring-2 ring-slate-900"
      style={{ background: color, width: size, height: size, fontSize: size * 0.4 }} aria-hidden>
      {initials}
    </span>
  );
}

// Páginas cujo conteúdo é específico de um post: ao trocar de perfil voltamos ao dashboard.
const reloadTarget = (path: string) => (path.startsWith("/posts/") && path !== "/posts/new" ? "/dashboard" : path);

export default function WorkspaceSwitcher({ workspaces, activeId }: { workspaces: WorkspaceItem[]; activeId: string }) {
  const pathname = usePathname() ?? "/dashboard";
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const active = workspaces.find((w) => w.id === activeId) ?? workspaces[0];

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  // Recarga completa: componentes cliente (calendário, contas, formulário) refazem os fetches no novo perfil.
  const go = () => window.location.assign(reloadTarget(pathname));

  async function switchTo(id: string) {
    if (busy) return;
    if (id === active?.id) { setOpen(false); return; }
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/workspaces/active", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? "Falha ao trocar de perfil");
      go();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erro de rede"); setBusy(false);
    }
  }

  async function create() {
    if (busy || !name.trim()) return;
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/workspaces", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: name.trim() }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? "Falha ao criar perfil");
      window.location.assign("/accounts");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erro de rede"); setBusy(false);
    }
  }

  if (!active) return null;
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open}
        className="flex items-center gap-2 rounded-full border border-slate-700 py-1 pl-1 pr-3 text-sm hover:bg-slate-800">
        <Avatar name={active.name} color={active.color} />
        <span className="max-w-36 truncate">{active.name}</span>
        <span className="text-xs text-slate-400">▾</span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-50 mt-2 w-72 rounded-lg border border-slate-700 bg-slate-900 p-2 shadow-xl">
          <div className="px-2 pb-1 text-xs uppercase tracking-wide text-slate-500">Trocar de perfil</div>
          <ul className="max-h-72 overflow-y-auto">
            {workspaces.map((w) => (
              <li key={w.id}>
                <button type="button" role="menuitem" disabled={busy} onClick={() => switchTo(w.id)}
                  className="flex w-full items-center gap-3 rounded px-2 py-2 text-left text-sm hover:bg-slate-800 disabled:opacity-50">
                  <Avatar name={w.name} color={w.color} size={32} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{w.name}</span>
                    <span className="block text-xs text-slate-400">{w.accounts} {w.accounts === 1 ? "rede conectada" : "redes conectadas"}</span>
                  </span>
                  {w.id === active.id && <span className="text-indigo-400">✓</span>}
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-1 border-t border-slate-800 pt-2">
            {adding ? (
              <form className="flex gap-2 px-1" onSubmit={(e) => { e.preventDefault(); create(); }}>
                <input autoFocus className={input} placeholder="Nome do perfil" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
                <button className={btn} disabled={busy || !name.trim()}>Criar</button>
              </form>
            ) : (
              <button type="button" onClick={() => setAdding(true)} className="w-full rounded px-2 py-2 text-left text-sm text-indigo-300 hover:bg-slate-800">+ Adicionar perfil</button>
            )}
            <Link href="/accounts#perfis" onClick={() => setOpen(false)} className="block rounded px-2 py-2 text-sm text-slate-300 hover:bg-slate-800">Gerenciar perfis</Link>
            {err && <p className="px-2 pt-1 text-xs text-red-400">{err}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
