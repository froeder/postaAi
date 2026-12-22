export const PROVIDERS = { YOUTUBE: "YouTube", INSTAGRAM: "Instagram", TIKTOK: "TikTok" } as const;
export const STATUS_LABEL: Record<string, string> = { DRAFT: "Rascunho", SCHEDULED: "Agendado", PROCESSING: "Processando", PUBLISHED: "Publicado", FAILED: "Falhou", PARTIAL: "Parcial" };
export const STATUS_COLOR: Record<string, string> = {
  DRAFT: "bg-slate-700", SCHEDULED: "bg-blue-700", PROCESSING: "bg-amber-600", PUBLISHED: "bg-emerald-700", FAILED: "bg-red-700", PARTIAL: "bg-orange-700",
};
export const input = "w-full rounded border border-slate-700 bg-slate-900 px-3 py-2 text-sm";
export const btn = "rounded bg-indigo-600 px-3 py-2 text-sm font-medium hover:bg-indigo-500 disabled:opacity-50";
export const btn2 = "rounded border border-slate-700 px-3 py-2 text-sm hover:bg-slate-800 disabled:opacity-50";