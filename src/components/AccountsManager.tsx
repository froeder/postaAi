"use client";
import { useEffect, useState } from "react";
import { PROVIDERS, btn, btn2, input } from "./ui";

type Acc = { id: string; provider: keyof typeof PROVIDERS; displayName: string; status: string; expiresAt: string | null };
type Ws = { id: string; name: string };

export default function AccountsManager({ mock, configured, callbackBase, activeWorkspaceId }: { mock: boolean; configured: Record<string, boolean>; callbackBase: string; activeWorkspaceId: string }) {
  const [list, setList] = useState<Acc[]>([]);
  const [workspaces, setWorkspaces] = useState<Ws[]>([]);
  const [provider, setProvider] = useState("YOUTUBE");
  const [name, setName] = useState("");
  const [err, setErr] = useState("");
  const load = () => fetch("/api/accounts").then((r) => r.json()).then((j) => setList(Array.isArray(j) ? j : [])).catch(() => setErr("Falha ao carregar contas"));
  const [msg, setMsg] = useState("");
  useEffect(() => {
    load();
    fetch("/api/workspaces").then((r) => r.json()).then((j) => setWorkspaces(Array.isArray(j?.workspaces) ? j.workspaces : [])).catch(() => {});
    const q = new URLSearchParams(window.location.search);
    if (q.get("error")) setErr(q.get("error")!);
    if (q.get("connected")) setMsg(`Conta conectada: ${q.get("connected")}${q.get("note") ? ` — ${q.get("note")}` : ""}`);
  }, []);
  async function add() {
    const r = await fetch("/api/accounts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ provider, displayName: name }) });
    if (!r.ok) setErr((await r.json()).error); else { setErr(""); setName(""); load(); }
  }
  async function del(id: string) {
    const r = await fetch(`/api/accounts/${id}`, { method: "DELETE" });
    if (!r.ok) setErr((await r.json()).error); else load();
  }
  async function move(id: string, workspaceId: string) {
    if (!workspaceId) return;
    const dest = workspaces.find((w) => w.id === workspaceId)?.name ?? "outro perfil";
    if (!confirm(`Mover esta conta para "${dest}"?`)) return;
    setErr(""); setMsg("");
    const r = await fetch(`/api/accounts/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ workspaceId }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setErr(j.error ?? "Falha ao mover"); return; }
    setMsg(`Conta movida para "${dest}"`);
    load();
  }
  async function action(id: string, kind: "test" | "refresh") {
    setErr(""); setMsg("");
    const r = await fetch(`/api/accounts/${id}/${kind}`, { method: "POST" });
    const j = await r.json();
    if (!r.ok) { setErr(j.error ?? "Falha na operação"); load(); return; }
    setMsg(kind === "test" ? (j.detail ?? "Conexão OK") : "Token renovado com sucesso");
    load();
  }
  return (
    <div className="space-y-4">
      <ul className="divide-y divide-slate-800 rounded border border-slate-800">
        {list.length === 0 && <li className="p-3 text-sm text-slate-400">Nenhuma conta conectada neste perfil.</li>}
        {list.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
            <span className="w-24 font-medium">{PROVIDERS[a.provider]}</span>
            <span>{a.displayName}</span>
            <span className={a.status === "ACTIVE" ? "text-emerald-400" : "text-amber-400"}>{a.status}</span>
            <span className="text-xs text-slate-400">
              {a.expiresAt ? `Expira: ${new Date(a.expiresAt).toLocaleString("pt-BR")}` : "Sem expiração"}
            </span>
            <div className="ml-auto flex gap-2">
              <button className={btn2} onClick={() => action(a.id, "test")}>Testar</button>
              <button className={btn2} onClick={() => action(a.id, "refresh")}>Renovar</button>
              {workspaces.length > 1 && (
                <select className={input + " w-auto"} value="" onChange={(e) => move(a.id, e.target.value)} aria-label="Mover para perfil">
                  <option value="">Mover para…</option>
                  {workspaces.filter((w) => w.id !== activeWorkspaceId).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </select>
              )}
              <button className={btn2} onClick={() => del(a.id)}>Remover</button>
            </div>
          </li>
        ))}
      </ul>
      {mock ? (
        <div className="flex gap-2">
          <select className={input + " max-w-40"} value={provider} onChange={(e) => setProvider(e.target.value)}>
            {Object.entries(PROVIDERS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <input className={input + " max-w-xs"} placeholder="Nome da conta (mock)" value={name} onChange={(e) => setName(e.target.value)} />
          <button className={btn} onClick={add}>Adicionar conta simulada</button>
        </div>
      ) : null}
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          {(["youtube", "instagram", "tiktok"] as const).map((s) => (
            <a key={s} href={configured[s] ? `/api/oauth/${s}/start` : undefined} aria-disabled={!configured[s]}
               className={btn + (configured[s] ? "" : " pointer-events-none opacity-40")} title={configured[s] ? "" : "Credenciais ausentes no .env"}>
              Conectar {PROVIDERS[s.toUpperCase() as keyof typeof PROVIDERS]}
            </a>
          ))}
        </div>
        <p className="text-xs text-slate-500">Redirect URI a cadastrar em cada provedor: <code>{callbackBase}/api/oauth/&lt;youtube|instagram|tiktok&gt;/callback</code></p>
      </div>
      {msg && <p className="text-sm text-emerald-400">{msg}</p>}
      {err && <p className="text-sm text-red-400">{err}</p>}
    </div>
  );
}