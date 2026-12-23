"use client";
import { useEffect, useState } from "react";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<unknown> };

/** Registra o service worker e mostra "Instalar app" quando o navegador permite. */
export default function InstallApp() {
  const [event, setEvent] = useState<InstallEvent | null>(null);

  useEffect(() => {
    navigator.serviceWorker?.register("/sw.js").catch(() => {});
    const onPrompt = (e: Event) => { e.preventDefault(); setEvent(e as InstallEvent); };
    const onInstalled = () => setEvent(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!event) return null;
  return (
    <button
      className="rounded bg-indigo-600 px-2 py-1 text-sm font-medium hover:bg-indigo-500"
      onClick={async () => { await event.prompt(); await event.userChoice; setEvent(null); }}
    >
      Instalar app
    </button>
  );
}
