import { z } from "zod";

export const targetSchema = z.object({
  accountId: z.string().min(1),
  title: z.string().max(200).default(""),
  description: z.string().max(5000).default(""),
  tags: z.array(z.string().max(60)).max(50).default([]),
  options: z.record(z.any()).default({}),
});

export const postSchema = z.object({
  mediaId: z.string().min(1),
  coverMediaId: z.string().nullish(),
  baseTitle: z.string().min(1).max(200),
  baseDescription: z.string().max(5000).default(""),
  mode: z.enum(["draft", "now", "schedule"]),
  scheduledAt: z.string().datetime().nullish(),
  timezone: z.string().default("America/Sao_Paulo"),
  targets: z.array(targetSchema).default([]),
}).superRefine((v, ctx) => {
  if (v.mode !== "draft" && v.targets.length === 0) ctx.addIssue({ code: "custom", path: ["targets"], message: "Selecione ao menos uma rede" });
  if (v.mode === "schedule" && !v.scheduledAt) ctx.addIssue({ code: "custom", path: ["scheduledAt"], message: "Informe data/hora" });
});
export type PostInput = z.infer<typeof postSchema>;