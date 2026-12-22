"use client";
import { useRouter } from "next/navigation";
import { PROVIDERS, STATUS_COLOR, STATUS_LABEL, btn2 } from "./ui";

type T = { id: string; provider: keyof typeof PROVIDERS; account: string; status: string; lastError: string | null; externalUrl: string | null; logs: { id: string; level: string; message: string; createdAt: string }[] };

export default function PostLogs({ postId, targets }: { postId: string; targets: T[] }) {
  const router = useRouter();
  const retry = async () => { await fetch(`/api/posts/${postId}/retry`, { method: "POST" }); router.refresh(); };
  if (!targets.length) return null;
  return (
    <div className="space-y-3">
      {targets.some((t) => t.status === "FAILED") && <button className={btn2} onClick={retry}>Tentar novamente (falhas)</button>}
      {targets.map((t) => (
        <div key={t.id} className="rounded border border-slate-800 p-3 text-sm">
          <div className="flex items-center gap-2">
            <b>{PROVIDERS[t.provider]}</b><span className="text-slate-400">{t.account}</span>
            <span className={`rounded px-2 py-0.5 text-xs ${STATUS_COLOR[t.status]}`}>{STATUS_LABEL[t.status]}</span>
            {t.externalUrl && <a className="underline" href={t.externalUrl} target="_blank">abrir</a>}
          </div>
          {t.lastError && <pre className="mt-2 whitespace-pre-wrap text-xs text-red-400">{t.lastError}</pre>}
          {t.logs.length > 0 && (
            <ul className="mt-2 space-y-0.5 text-xs text-slate-400">
              {t.logs.map((l) => <li key={l.id}>{new Date(l.createdAt).toLocaleString("pt-BR")} [{l.level}] {l.message}</li>)}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}