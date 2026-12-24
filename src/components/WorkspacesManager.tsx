"use client";
import { useEffect, useState } from "react";
import { Avatar } from "./WorkspaceSwitcher";
import { btn, btn2, input } from "./ui";

type W = { id: string; name: string; color: string; accounts: number; posts: number };
const COLORS = ["#6366f1", "#ec4899", "#f59e0b", "#10b981", "#06b6d4", "#ef4444", "#8b5cf6", "#64748b"];

async function call(url: string, init?: RequestInit): Promise<Record<string, unknown>> {
  const r = await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...init?.headers } });
  const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok) throw new Error(typeof j.error === "string" ? j.error : `Erro HTTP ${r.status}`);
  return j;
}

export default function WorkspacesManager({ activeId }: { activeId: string }) {
  const [list, setList] = useState<W[]>([]);
  const [name, setName] = useState("");
  const [color, setColor] = useState(COLORS[1]);
  const [edit, setEdit] = useState<{ id: string; name: string; color: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const load = () => call("/api/workspaces").then((j) => setList((j.workspaces as W[]) ?? [])).catch((e: Error) => setErr(e.message));
  useEffect(() => { load(); }, []);

  async function run(fn: () => Promise<unknown>, reload = false) {
    if (busy) return;
    setBusy(true); setErr("");
    try {
      await fn();
      if (reload) { window.location.reload(); return; }
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erro");
    }
    setBusy(false);
  }

  const create = () => run(async () => {
    await call("/api/workspaces", { method: "POST", body: JSON.stringify({ name: name.trim(), color }) });
    setName("");
  }, true); // novo perfil vira o ativo
  const save = () => edit && run(async () => {
    await call(`/api/workspaces/${edit.id}`, { method: "PATCH", body: JSON.stringify({ name: edit.name.trim(), color: edit.color }) });
    setEdit(null);
  }, true); // atualiza o seletor do topo
  const remove = (w: W) => {
    if (!confirm(`Excluir o perfil "${w.name}"?`)) return;
    run(() => call(`/api/workspaces/${w.id}`, { method: "DELETE" }), w.id === activeId);
  };
  const activate = (id: string) => run(() => call("/api/workspaces/active", { method: "POST", body: JSON.stringify({ id }) }), true);

  const Swatches = ({ value, onChange }: { value: string; onChange: (c: string) => void }) => (
    <div className="flex gap-1">
      {COLORS.map((c) => (
        <button key={c} type="button" aria-label={`Cor ${c}`} onClick={() => onChange(c)}
          className={`h-6 w-6 rounded-full ${value === c ? "ring-2 ring-white" : ""}`} style={{ background: c }} />
      ))}
    </div>
  );

  return (
    <div className="space-y-4">
      <ul className="divide-y divide-slate-800 rounded border border-slate-800">
        {list.map((w) => (
          <li key={w.id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
            {edit?.id === w.id ? (
              <form className="flex flex-1 flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); save(); }}>
                <Avatar name={edit.name || w.name} color={edit.color} size={32} />
                <input className={input + " max-w-xs"} maxLength={40} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
                <Swatches value={edit.color} onChange={(c) => setEdit({ ...edit, color: c })} />
                <button className={btn} disabled={busy || !edit.name.trim()}>Salvar</button>
                <button type="button" className={btn2} onClick={() => setEdit(null)}>Cancelar</button>
              </form>
            ) : (
              <>
                <Avatar name={w.name} color={w.color} size={32} />
                <span className="font-medium">{w.name}</span>
                {w.id === activeId && <span className="rounded bg-indigo-700 px-2 py-0.5 text-xs">Ativo</span>}
                <span className="text-xs text-slate-400">{w.accounts} conta(s) · {w.posts} post(s)</span>
                <div className="ml-auto flex gap-2">
                  {w.id !== activeId && <button className={btn2} disabled={busy} onClick={() => activate(w.id)}>Usar este</button>}
                  <button className={btn2} disabled={busy} onClick={() => setEdit({ id: w.id, name: w.name, color: w.color })}>Editar</button>
                  <button className={btn2} disabled={busy || list.length <= 1 || w.accounts > 0 || w.posts > 0}
                    title={w.accounts || w.posts ? "Mova ou remova as contas e posts antes" : list.length <= 1 ? "Precisa existir ao menos um perfil" : ""}
                    onClick={() => remove(w)}>Excluir</button>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
      <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); create(); }}>
        <input className={input + " max-w-xs"} placeholder="Nome do novo perfil (ex.: Loja, Pessoal)" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        <Swatches value={color} onChange={setColor} />
        <button className={btn} disabled={busy || !name.trim()}>Adicionar perfil</button>
      </form>
      {err && <p className="text-sm text-red-400">{err}</p>}
    </div>
  );
}
