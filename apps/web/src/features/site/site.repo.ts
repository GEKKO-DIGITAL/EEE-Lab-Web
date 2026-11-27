import "server-only";

import { unstable_cache } from "next/cache";

import {
  COLLECTIONS,
  publicStatsSchema,
  siteSettingsSchema,
  type PublicStats,
  type SiteSettings,
} from "@eee/schemas";

import { getDb } from "@/lib/db";

export const CACHE_TAGS = {
  stats: "stats",
  settings: "settings",
  people: "people",
  papers: "papers",
  events: "events",
  news: "news",
  research: "research",
  projects: "projects",
  achievements: "achievements",
  gallery: "gallery",
  zzzThings: "zzzThings",
} as const;

const DEFAULT_STATS: PublicStats = {
  students: 0,
  alumni: 0,
  teachers: 0,
  papers: 0,
  events: 0,
  projects: 0,
  researchAreas: 0,
  updatedAt: new Date(0).toISOString(),
};

async function readStats(): Promise<PublicStats> {
  const db = await getDb();
  const row = await db.collection<PublicStats & { id: string }>(COLLECTIONS.stats).get("public");
  if (!row) return DEFAULT_STATS;
  const parsed = publicStatsSchema.safeParse(row);
  return parsed.success ? parsed.data : DEFAULT_STATS;
}

/** One document read, cached for 5 min and invalidated on publish. */
export const getPublicStats = unstable_cache(readStats, ["public-stats"], {
  tags: [CACHE_TAGS.stats],
  revalidate: 300,
});

async function readSettings(): Promise<SiteSettings | null> {
  const db = await getDb();
  const row = await db.collection<SiteSettings & { id: string }>(COLLECTIONS.settings).get("site");
  if (!row) return null;
  const parsed = siteSettingsSchema.safeParse(row);
  return parsed.success ? parsed.data : null;
}

export const getSiteSettings = unstable_cache(readSettings, ["site-settings"], {
  tags: [CACHE_TAGS.settings],
  revalidate: 600,
});

export async function saveSettings(s: SiteSettings) {
  const db = await getDb();
  await db
    .collection<SiteSettings & { id: string }>(COLLECTIONS.settings)
    .set("site", { ...s, id: "site" });
}

export async function saveStats(s: PublicStats) {
  const db = await getDb();
  await db
    .collection<PublicStats & { id: string }>(COLLECTIONS.stats)
    .set("public", { ...s, id: "public" });
}
