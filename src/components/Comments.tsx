"use client";
import { useCallback, useEffect, useState } from "react";
import { btn, btn2, input } from "./ui";

type Status = "PENDING" | "APPROVED" | "SENDING" | "REPLIED" | "IGNORED" | "FAILED";
type Comment = {
  id: string; username: string; text: string; mediaCaption: string; mediaUrl: string | null; commentedAt: string;
  category: string | null; reply: string; status: Status; lastError: string | null; approvedAt: string | null; repliedAt: string | null;
};
type Settings = { enabled: boolean; autoPraise: boolean; syncHours: number; gapMinutes: number; tone: string; context: string };
type State = { lastSync: number; lastSend: number; syncRequested: number; error: string | null; warning: string | null };

const TABS = [
  { key: "todo", label: "Para aprovar", has: ["PENDING", "FAILED"] },
  { key: "queue", label: "Na fila", has: ["APPROVED", "SENDING"] },
  { key: "done", label: "Respondidos", has: ["REPLIED"] },
  { key: "ignored", label: "Ignorados", has: ["IGNORED"] },
] as const;
const CATEGORY: Record<string, [string, string]> = {
  elogio: ["Elogio", "bg-emerald-800"], pergunta: ["Pergunta", "bg-blue-800"], serio: ["Precisa de você", "bg-amber-700"], spam: ["Spam", "bg-slate-700"],
};
const when = (d: string | number) => new Date(d).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export default function Comments() {
  const [data, setData] = useState<{ settings: Settings; state: State; comments: Comment[] } | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("todo");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [hints, setHints] = useState<Record<string, string>>({});
  const [form, setForm] = useState<Settings | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/comments");
      if (!r.ok) throw new Error();
      setData(await r.json());
    } catch { setMsg({ ok: false, text: "Não consegui carregar os comentários." }); }
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(() => { if (!document.hidden) load(); }, 20_000);
    return () => clearInterval(t);
  }, [load]);

  async function call(key: string, url: string, method: string, body?: unknown, okText?: string) {
    setBusy(key); setMsg(null);
    try {
      const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
      if (!r.ok) { setMsg({ ok: false, text: (await r.json().catch(() => ({}))).error ?? "Algo deu errado" }); return false; }
      if (okText) setMsg({ ok: true, text: okText });
      return true;
    } catch { setMsg({ ok: false, text: "Sem conexão com o servidor." }); return false; }
    finally { await load(); setBusy(""); }
  }

  async function suggest(id: string) {
    if (!(await call(`ai-${id}`, `/api/comments/${id}/suggest`, "POST", { hint: hints[id] ?? "" }))) return;
    setDrafts(({ [id]: _, ...rest }) => rest); // mostra a sugestão nova no lugar do que estava digitado
  }

  if (!data) return <p className="text-sm text-slate-400">{msg?.text ?? "Carregando…"}</p>;
  const { state, comments } = data;
  const cfg = form ?? data.settings;
  const edit = (p: Partial<Settings>) => setForm({ ...cfg, ...p });
  const syncing = data.settings.enabled && state.syncRequested > state.lastSync;
  const queue = comments.filter((c) => c.status === "APPROVED").sort((a, b) => (a.approvedAt ?? "").localeCompare(b.approvedAt ?? ""));
  const current = TABS.find((t) => t.key === tab)!;
  const inTab = (t: (typeof TABS)[number]) => comments.filter((c) => (t.has as readonly string[]).includes(c.status));
  const list = tab === "queue" ? [...comments.filter((c) => c.status === "SENDING"), ...queue] : inTab(current);
  const eta = (c: Comment) => {
    const gap = data.settings.gapMinutes * 60_000;
    return Math.max(Date.now(), state.lastSend + gap) + queue.indexOf(c) * gap;
  };

  return (
    <div className="space-y-4">
      <section className="space-y-3 rounded border border-slate-800 p-3">
        <label className="flex items-center gap-2 font-medium">
          <input type="checkbox" checked={cfg.enabled} onChange={(e) => edit({ enabled: e.target.checked })} /> Buscar comentários e sugerir respostas
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={cfg.autoPraise} onChange={(e) => edit({ autoPraise: e.target.checked })} />
          <span>Responder elogios sozinho <span className="block text-xs text-slate-400">Sem passar por você. Perguntas e assuntos sérios continuam esperando sua aprovação.</span></span>
        </label>
        <div className="flex flex-wrap gap-3 text-sm">
          <label>Buscar a cada (horas)<input type="number" min={1} max={24} className={input} value={cfg.syncHours} onChange={(e) => edit({ syncHours: Number(e.target.value) })} /></label>
          <label>Entre respostas (minutos)<input type="number" min={2} max={120} className={input} value={cfg.gapMinutes} onChange={(e) => edit({ gapMinutes: Number(e.target.value) })} /></label>
        </div>
        <label className="block text-sm">Sobre o canal e os jogos
          <span className="block text-xs text-slate-400">A IA consulta isto antes de responder. Diga qual jogo é, a versão, os mods e as respostas para as perguntas que mais aparecem.</span>
          <textarea rows={6} maxLength={6000} className={input} value={cfg.context} onChange={(e) => edit({ context: e.target.value })}
            placeholder={"Ex.: Jogo Project Zomboid, build 42, com mods.\nMods que uso: ...\nMeu personagem: traços ...\nLives: terça e quinta, 20h"} />
        </label>
        <label className="block text-sm">Seu jeito de falar<textarea rows={2} className={input} value={cfg.tone} onChange={(e) => edit({ tone: e.target.value })} /></label>
        <div className="flex flex-wrap items-center gap-3">
          <button className={btn} disabled={!form || !!busy} onClick={async () => { if (await call("cfg", "/api/comments/settings", "PUT", cfg, "Salvo.")) setForm(null); }}>Salvar</button>
          <button className={btn2} disabled={!data.settings.enabled || syncing || !!busy} onClick={() => call("sync", "/api/comments/sync", "POST")}>{syncing ? "Buscando…" : "Buscar agora"}</button>
          <span className="text-xs text-slate-400">
            {!data.settings.enabled ? "Desligado: não busca nem envia nada." : state.lastSync ? `Última busca: ${when(state.lastSync)}` : "A primeira busca começa em instantes."}
          </span>
        </div>
      </section>

      {state.error && <p className="break-words rounded border border-red-900 p-3 text-sm text-red-400">{state.error}</p>}
      {state.warning && <p className="break-words rounded border border-amber-900 p-3 text-sm text-amber-400">{state.warning}</p>}
      {msg && <p className={`text-sm ${msg.ok ? "text-emerald-400" : "text-red-400"}`}>{msg.text}</p>}

      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button key={t.key} className={t.key === tab ? btn : btn2} onClick={() => setTab(t.key)}>{t.label} ({inTab(t).length})</button>
        ))}
      </div>

      {list.length === 0 && <p className="text-sm text-slate-400">Nada aqui agora.</p>}
      <ul className="space-y-3">
        {list.map((c) => {
          const text = drafts[c.id] ?? c.reply;
          const cat = c.category ? CATEGORY[c.category] : null;
          return (
            <li key={c.id} className="space-y-2 rounded border border-slate-800 p-3">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">{c.username ? `@${c.username}` : "Alguém"}</span>
                {cat && <span className={`rounded px-2 py-0.5 text-xs ${cat[1]}`}>{cat[0]}</span>}
                {c.status === "FAILED" && <span className="rounded bg-red-700 px-2 py-0.5 text-xs">Não enviado</span>}
                <span className="text-xs text-slate-400">{when(c.commentedAt)}</span>
                {c.mediaUrl?.startsWith("https://") && <a className="text-xs underline" href={c.mediaUrl} target="_blank" rel="noopener noreferrer">ver post</a>}
              </div>
              <p className="whitespace-pre-wrap break-words">{c.text}</p>
              {c.mediaCaption && <p className="truncate text-xs text-slate-500">Vídeo: {c.mediaCaption}</p>}
              {c.lastError && c.status !== "REPLIED" && <p className="break-words text-xs text-red-400">{c.lastError}</p>}
              {tab === "todo" ? (
                <>
                  <textarea rows={2} aria-label="Resposta" className={input} value={text} maxLength={1000}
                    placeholder={c.category ? "Sem sugestão da IA. Escreva a sua resposta." : "A IA ainda não analisou. Você já pode responder."}
                    onChange={(e) => setDrafts((d) => ({ ...d, [c.id]: e.target.value }))} />
                  <div className="flex gap-2">
                    <button className={btn} disabled={!text.trim() || !!busy} onClick={() => call(c.id, `/api/comments/${c.id}`, "PATCH", { action: "approve", reply: text }, "Aprovado. Entrou na fila.")}>Aprovar</button>
                    <button className={btn2} disabled={!!busy} onClick={() => call(c.id, `/api/comments/${c.id}`, "PATCH", { action: "ignore" })}>Ignorar</button>
                  </div>
                  <div className="flex gap-2">
                    <input className={input + " min-w-0"} aria-label="Dica para a IA" placeholder="Dica para a IA (opcional)" maxLength={1000} value={hints[c.id] ?? ""}
                      onChange={(e) => setHints((h) => ({ ...h, [c.id]: e.target.value }))} />
                    <button className={btn2 + " shrink-0"} disabled={!!busy} onClick={() => suggest(c.id)}>{busy === `ai-${c.id}` ? "Pensando…" : "Gerar de novo"}</button>
                  </div>
                </>
              ) : (
                <>
                  {c.reply && c.status !== "IGNORED" && <p className="whitespace-pre-wrap break-words border-l-2 border-indigo-600 pl-3 text-sm text-slate-300">{c.reply}</p>}
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
                    {c.status === "SENDING" && "Enviando…"}
                    {c.status === "APPROVED" && (data.settings.enabled ? `Sai por volta de ${when(eta(c))}` : "Parado: as respostas estão desligadas.")}
                    {c.status === "REPLIED" && c.repliedAt && `Respondido em ${when(c.repliedAt)}`}
                    {(c.status === "APPROVED" || c.status === "IGNORED") && (
                      <button className={btn2} disabled={!!busy} onClick={() => call(c.id, `/api/comments/${c.id}`, "PATCH", { action: "reopen" })}>{c.status === "APPROVED" ? "Tirar da fila" : "Voltar para aprovar"}</button>
                    )}
                  </div>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
