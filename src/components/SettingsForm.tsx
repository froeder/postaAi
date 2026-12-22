"use client";
import { useEffect, useState } from "react";
import { btn, btn2, input } from "./ui";

export default function SettingsForm() {
  const [f, setF] = useState({ omnirouteBaseUrl: "", omnirouteModel: "", omnirouteApiKey: "", timezone: "", cleanupDays: 0 });
  const [hasKey, setHasKey] = useState(false);
  const [msg, setMsg] = useState("");
  const [test, setTest] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/settings").then((r) => r.json()).then((s) => {
      setF({ omnirouteBaseUrl: s.omnirouteBaseUrl, omnirouteModel: s.omnirouteModel, omnirouteApiKey: "", timezone: s.timezone, cleanupDays: s.cleanupDays });
      setHasKey(s.hasApiKey);
    });
  }, []);

  const set = (k: keyof typeof f, v: string | number) => setF((s) => ({ ...s, [k]: v }));

  async function save() {
    setBusy(true); setMsg("");
    const r = await fetch("/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
    setBusy(false);
    if (!r.ok) return setMsg((await r.json()).error ?? "Erro ao salvar");
    setMsg("Salvo."); if (f.omnirouteApiKey) setHasKey(true); set("omnirouteApiKey", "");
  }

  async function testConn() {
    setBusy(true); setTest(null);
    const r = await fetch("/api/settings/test", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ baseUrl: f.omnirouteBaseUrl, model: f.omnirouteModel, apiKey: f.omnirouteApiKey }),
    });
    const j = await r.json(); setBusy(false);
    if (!j.ok) return setTest({ ok: false, text: j.error });
    const m = j.modelFound === false ? ` Atenção: modelo "${f.omnirouteModel}" não está na lista.` : "";
    setTest({ ok: j.modelFound !== false, text: `Conectado em ${j.ms}ms · ${j.models.length} modelos.${m}` });
  }

  return (
    <div className="max-w-xl space-y-6">
      <section className="space-y-2">
        <h2 className="font-medium">OmniRoute (IA)</h2>
        <label className="block text-sm">Base URL
          <input className={input} value={f.omnirouteBaseUrl} onChange={(e) => set("omnirouteBaseUrl", e.target.value)} placeholder="http://omniroute:20128/v1" />
        </label>
        <label className="block text-sm">API Key {hasKey && <span className="text-xs text-slate-400">(salva; deixe vazio para manter)</span>}
          <input type="password" className={input} value={f.omnirouteApiKey} onChange={(e) => set("omnirouteApiKey", e.target.value)} autoComplete="off" />
        </label>
        <label className="block text-sm">Modelo
          <input className={input} value={f.omnirouteModel} onChange={(e) => set("omnirouteModel", e.target.value)} />
        </label>
        <div className="flex items-center gap-3">
          <button className={btn2} disabled={busy} onClick={testConn}>Testar conexão</button>
          {test && <span className={`text-sm ${test.ok ? "text-emerald-400" : "text-red-400"}`}>{test.text}</span>}
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="font-medium">Geral</h2>
        <label className="block text-sm">Fuso horário padrão
          <input className={input} value={f.timezone} onChange={(e) => set("timezone", e.target.value)} placeholder="America/Sao_Paulo" />
        </label>
        <label className="block text-sm">Apagar vídeos locais após X dias da publicação (0 = nunca)
          <input type="number" min={0} className={input} value={f.cleanupDays} onChange={(e) => set("cleanupDays", Math.max(0, Number(e.target.value) || 0))} />
        </label>
      </section>

      <div className="flex items-center gap-3">
        <button className={btn} disabled={busy} onClick={save}>Salvar</button>
        {msg && <span className="text-sm text-slate-300">{msg}</span>}
      </div>
    </div>
  );
}
