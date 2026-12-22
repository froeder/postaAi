"use client";
import { useEffect, useState } from "react";
import { PROVIDERS, btn, btn2, input } from "./ui";

type Acc = { id: string; provider: keyof typeof PROVIDERS; displayName: string; status: string; expiresAt: string | null };

export default function AccountsManager({ mock }: { mock: boolean }) {
  const [list, setList] = useState<Acc[]>([]);
  const [provider, setProvider] = useState("YOUTUBE");
  const [name, setName] = useState("");
  const [err, setErr] = useState("");
  const load = () => fetch("/api/accounts").then((r) => r.json()).then(setList);
  useEffect(() => { load(); }, []);
  async function add() {
    const r = await fetch("/api/accounts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ provider, displayName: name }) });
    if (!r.ok) setErr((await r.json()).error); else { setErr(""); setName(""); load(); }
  }
  async function del(id: string) {
    const r = await fetch(`/api/accounts/${id}`, { method: "DELETE" });
    if (!r.ok) setErr((await r.json()).error); else load();
  }
  return (
    <div className="space-y-4">
      <ul className="divide-y divide-slate-800 rounded border border-slate-800">
        {list.length === 0 && <li className="p-3 text-sm text-slate-400">Nenhuma conta conectada.</li>}
        {list.map((a) => (
          <li key={a.id} className="flex items-center gap-3 p-3 text-sm">
            <span className="w-24 font-medium">{PROVIDERS[a.provider]}</span>
            <span>{a.displayName}</span>
            <span className="text-slate-400">{a.status}</span>
            <button className={btn2 + " ml-auto"} onClick={() => del(a.id)}>Remover</button>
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
      ) : <p className="text-sm text-slate-400">Conexão OAuth real será implementada na Etapa 4.</p>}
      {err && <p className="text-sm text-red-400">{err}</p>}
    </div>
  );
}