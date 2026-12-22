import type { Provider } from "@prisma/client";
import { env } from "../lib/env";
import { instagramPublisher } from "./instagram";
import { mockPublisher } from "./mock";
import { tiktokPublisher } from "./tiktok";
import type { Publisher } from "./types";
import { youtubePublisher } from "./youtube";

export function getPublisher(provider: Provider, accountExternalId: string): Publisher {
  if (env.mock || accountExternalId.startsWith("mock-")) return mockPublisher;
  return { YOUTUBE: youtubePublisher, INSTAGRAM: instagramPublisher, TIKTOK: tiktokPublisher }[provider];
}