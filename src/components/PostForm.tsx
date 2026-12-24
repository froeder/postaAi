"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PROVIDERS, btn, btn2, input } from "./ui";

type Acc = { id: string; provider: keyof typeof PROVIDERS; displayName: string };
type MediaT = { id: string; originalName: string; mime: string; durationSec?: number | null };
type Target = { title: string; description: string; tags: string };
export type PostInit = {
  id?: string; media: MediaT; baseTitle: string; baseDescription: string; mode: "draft" | "now" | "schedule";
  scheduledAt?: string | null; timezone: string; targets: Record<string, Target>;
};

function toLocalInput(iso?: string | null, tz = "America/Sao_Paulo") {
  if (!iso) return "";
  const p = new Intl.DateTimeFormat("sv-SE", { timeZone: tz, dateStyle: "short", timeStyle: "short" }).format(new Date(iso));
  return p.replace(" ", "T");
}
// Converte "YYYY-MM-DDTHH:mm" no fuso tz para ISO UTC.
function fromLocalInput(v: string, tz: string) {
  const asUtc = new Date(v + ":00Z").getTime();
  const shown = new Date(new Intl.DateTimeFormat("sv-SE", { timeZone: tz, dateStyle: "short", timeStyle: "medium" }).format(new Date(asUtc)).replace(" ", "T") + "Z").getTime();
  return new Date(asUtc - (shown - asUtc)).toISOString();
}

export default function PostForm({ init, tz, workspaceId }: { init?: PostInit; tz: string; workspaceId?: string }) {
  const router = useRouter();
  const [accounts, setAccounts] = useState<Acc[]>([]);
  const [media, setMedia] = useState<MediaT | null>(init?.media ?? null);
  const [progress, setProgress] = useState<number | null>(null);
  const [title, setTitle] = useState(init?.baseTitle ?? "");
  const [desc, setDesc] = useState(init?.baseDescription ?? "");
  const [mode, setMode] = useState<"draft" | "now" | "schedule">(init?.mode ?? "draft");
  const [when, setWhen] = useState(toLocalInput(init?.scheduledAt, init?.timezone ?? tz));
  const [timezone, setTimezone] = useState(init?.timezone ?? tz);
  const [sel, setSel] = useState<Record<string, Target>>(init?.targets ?? {});
  const [tab, setTab] = useState<string>("");
  const [cover, setCover] = useState<string | null>(null);
  const [frameT, setFrameT] = useState(0);
  const [thumbKey, setThumbKey] = useState(0);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [aiTopic, setAiTopic] = useState("");
  const [aiTone, setAiTone] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiErr, setAiErr] = useState("");

  useEffect(() => {
    // Edição usa o perfil do post (pode diferir do perfil ativo); criação usa o perfil ativo.
    const url = workspaceId ? `/api/accounts?workspaceId=${encodeURIComponent(workspaceId)}` : "/api/accounts";
    fetch(url).then((r) => r.json()).then((j) => setAccounts(Array.isArray(j) ? j : [])).catch(() => setErr("Falha ao carregar contas"));
  }, [workspaceId]);

  function upload(file: File, asCover = false) {
    setErr(""); setProgress(0);
    const fd = new FormData(); fd.append("file", file);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/media/upload");
    xhr.upload.onprogress = (e) => e.lengthComputable && setProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      setProgress(null);
      let j: any = {}; try { j = JSON.parse(xhr.responseText); } catch {}
      if (xhr.status !== 200) return setErr(j.error ?? "Falha no upload");
      if (asCover) setCover(j.id); else setMedia(j);
    };
    xhr.onerror = () => { setProgress(null); setErr("Erro de rede no upload"); };
    xhr.send(fd);
  }

  function toggle(a: Acc) {
    setSel((s) => {
      const n = { ...s };
      if (n[a.id]) delete n[a.id]; else n[a.id] = { title: "", description: "", tags: "" };
      return n;
    });
    setTab(a.id);
  }
  const setT = (id: string, k: keyof Target, v: string) => setSel((s) => ({ ...s, [id]: { ...s[id], [k]: v } }));

  async function pickFrame() {
    if (!media) return;
    await fetch(`/api/media/${media.id}/thumb`, { method: "POST", body: JSON.stringify({ t: frameT }) });
    setCover(null); setThumbKey((k) => k + 1);
  }

  async function submit(m: "draft" | "now" | "schedule") {
    setErr("");
    if (!media) return setErr("Envie um vídeo");
    if (m === "schedule" && !when) return setErr("Informe data/hora");
    setBusy(true);
    const body = {
      mediaId: media.id, coverMediaId: cover, baseTitle: title, baseDescription: desc, mode: m, timezone,
      scheduledAt: m === "schedule" ? fromLocalInput(when, timezone) : null,
      targets: Object.entries(sel).map(([accountId, t]) => ({
        accountId, title: t.title, description: t.description,
        tags: t.tags.split(",").map((x) => x.trim()).filter(Boolean),
      })),
    };
    const r = await fetch(init?.id ? `/api/posts/${init.id}` : "/api/posts", { method: init?.id ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    setBusy(false);
    if (!r.ok) return setErr((await r.json()).error ?? "Erro ao salvar");
    router.push("/dashboard"); router.refresh();
  }

  async function generate() {
    setAiErr(""); setAiBusy(true);
    try {
      const r = await fetch("/api/ai/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ topic: aiTopic, tone: aiTone }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Falha ao gerar");
      const tag = (a: string[]) => a.map((h) => "#" + h.replace(/^#/, "")).join(" ");
      if (j.youtube.title) setTitle(j.youtube.title);
      if (j.youtube.description) setDesc(j.youtube.description);
      setSel((s) => {
        const n = { ...s };
        for (const a of accounts) {
          if (!n[a.id]) continue;
          if (a.provider === "YOUTUBE") n[a.id] = { title: j.youtube.title, description: j.youtube.description, tags: j.youtube.tags.join(", ") };
          else if (a.provider === "INSTAGRAM") n[a.id] = { title: "", description: `${j.instagram.caption}\n\n${tag(j.instagram.hashtags)}`.trim(), tags: "" };
          else n[a.id] = { title: "", description: `${j.tiktok.caption} ${tag(j.tiktok.hashtags)}`.trim(), tags: "" };
        }
        return n;
      });
    } catch (e) { setAiErr(e instanceof Error ? e.message : "Erro"); }
    setAiBusy(false);
  }

  const isVideo = media?.mime.startsWith("video/");
  return (
    <div className="space-y-5">
      <section>
        {!media ? (
          <div
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) upload(f); }}
            onClick={() => fileRef.current?.click()}
            className={`cursor-pointer rounded border-2 border-dashed p-10 text-center text-sm ${drag ? "border-indigo-500 bg-slate-900" : "border-slate-700"}`}>
            {progress !== null ? (
              <div><div className="mb-2">Enviando… {progress}%</div><div className="h-2 rounded bg-slate-800"><div className="h-2 rounded bg-indigo-500" style={{ width: `${progress}%` }} /></div></div>
            ) : "Arraste o vídeo aqui ou clique para selecionar"}
            <input ref={fileRef} type="file" accept="video/*" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          </div>
        ) : (
          <div className="space-y-2">
            {isVideo && <video key={media.id} src={`/api/media/${media.id}/file`} controls className="max-h-80 rounded bg-black" onTimeUpdate={(e) => setFrameT(e.currentTarget.currentTime)} />}
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-slate-400">{media.originalName}</span>
              <button className={btn2} onClick={() => setMedia(null)}>Trocar vídeo</button>
              {isVideo && <button className={btn2} onClick={pickFrame}>Usar frame atual ({frameT.toFixed(1)}s) como capa</button>}
              <label className={btn2 + " cursor-pointer"}>Enviar capa<input type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0], true)} /></label>
              {progress !== null && <span>{progress}%</span>}
            </div>
            <img key={thumbKey + (cover ?? "")} src={`/api/media/${cover ?? media.id}/thumb?k=${thumbKey}`} alt="" className="h-24 rounded border border-slate-800" onError={(e) => (e.currentTarget.style.display = "none")} />
          </div>
        )}
      </section>

      <section className="space-y-2">
        <input className={input} placeholder="Título base" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
        <textarea className={input} rows={4} placeholder="Descrição base" value={desc} onChange={(e) => setDesc(e.target.value)} />
      </section>

      <section className="space-y-2 rounded border border-slate-800 p-3">
        <div className="text-sm font-medium">Assistente de IA (OmniRoute)</div>
        <textarea className={input} rows={3} placeholder="Tema, resumo ou roteiro do vídeo" value={aiTopic} onChange={(e) => setAiTopic(e.target.value)} />
        <div className="flex flex-wrap items-center gap-2">
          <input className={input + " max-w-xs"} placeholder="Tom de voz (opcional)" value={aiTone} onChange={(e) => setAiTone(e.target.value)} />
          <button type="button" className={btn} disabled={aiBusy || aiTopic.trim().length < 3} onClick={generate}>{aiBusy ? "Gerando…" : "Gerar textos com IA"}</button>
        </div>
        <p className="text-xs text-slate-500">Preenche título/descrição base e as abas das redes selecionadas. Tudo continua editável.</p>
        {aiErr && <p className="text-sm text-red-400">{aiErr}</p>}
      </section>

      <section className="space-y-2">
        <div className="text-sm font-medium">Redes de destino</div>
        {accounts.length === 0 && <p className="text-sm text-slate-400">Nenhuma conta. Adicione em <a className="underline" href="/accounts">Contas</a>.</p>}
        <div className="flex flex-wrap gap-3">
          {accounts.map((a) => (
            <label key={a.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={!!sel[a.id]} onChange={() => toggle(a)} />{PROVIDERS[a.provider]} · {a.displayName}
            </label>
          ))}
        </div>
        {Object.keys(sel).length > 0 && (
          <div className="rounded border border-slate-800 p-3">
            <div className="mb-2 flex gap-2">
              {accounts.filter((a) => sel[a.id]).map((a) => (
                <button key={a.id} className={`rounded px-2 py-1 text-xs ${tab === a.id ? "bg-indigo-600" : "bg-slate-800"}`} onClick={() => setTab(a.id)}>{PROVIDERS[a.provider]}</button>
              ))}
            </div>
            {sel[tab] ? (
              <div className="space-y-2">
                <input className={input} placeholder="Título (vazio = base)" value={sel[tab].title} onChange={(e) => setT(tab, "title", e.target.value)} />
                <textarea className={input} rows={3} placeholder="Descrição/legenda (vazio = base)" value={sel[tab].description} onChange={(e) => setT(tab, "description", e.target.value)} />
                <input className={input} placeholder="Tags separadas por vírgula" value={sel[tab].tags} onChange={(e) => setT(tab, "tags", e.target.value)} />
              </div>
            ) : <p className="text-xs text-slate-400">Selecione uma aba.</p>}
          </div>
        )}
      </section>

      <section className="flex flex-wrap items-end gap-3">
        <label className="text-sm">Data/hora
          <input type="datetime-local" className={input} value={when} onChange={(e) => setWhen(e.target.value)} />
        </label>
        <label className="text-sm">Fuso
          <input className={input} value={timezone} onChange={(e) => setTimezone(e.target.value)} />
        </label>
      </section>

      {err && <p className="text-sm text-red-400">{err}</p>}
      <div className="flex gap-2">
        <button disabled={busy} className={btn2} onClick={() => submit("draft")}>Salvar rascunho</button>
        <button disabled={busy} className={btn} onClick={() => submit("schedule")}>Agendar</button>
        <button disabled={busy} className={btn} onClick={() => submit("now")}>Publicar agora</button>
      </div>
    </div>
  );
}