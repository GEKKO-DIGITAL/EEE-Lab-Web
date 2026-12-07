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

/** Uncached read for the admin form, so saving never writes back a stale cached copy. */
export const getSiteSettingsFresh = readSettings;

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

/** Recount public headline numbers directly from source collections. */
export async function computePublicStats(): Promise<PublicStats> {
  const db = await getDb();
  const count = (name: string, where: Array<readonly [string, "==", unknown]> = []) =>
    db.collection<{ id: string }>(name).count({ where: [...where] });
  const [students, alumni, teachers, papers, events, projects, researchAreas] = await Promise.all([
    count(COLLECTIONS.people, [
      ["type", "==", "student"],
      ["visibility", "==", "public"],
    ]),
    count(COLLECTIONS.people, [
      ["type", "==", "alumni"],
      ["visibility", "==", "public"],
    ]),
    count(COLLECTIONS.people, [
      ["type", "==", "teacher"],
      ["visibility", "==", "public"],
    ]),
    count(COLLECTIONS.papers, [["status", "==", "published"]]),
    count(COLLECTIONS.events, [["status", "==", "published"]]),
    count(COLLECTIONS.projects, [["status", "==", "published"]]),
    count(COLLECTIONS.researchAreas, [["active", "==", true]]),
  ]);
  return {
    students,
    alumni,
    teachers,
    papers,
    events,
    projects,
    researchAreas,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Recount public stats ONLY in memory/demo mode where Cloud Function Firestore
 * triggers (`onPersonWritten`, etc.) are not running. In Firestore mode, relying
 * on triggers avoids overwriting `stats/public` right before `FieldValue.increment`
 * fires and double-counting transitions.
 */
export async function recountPublicStatsIfMemory(): Promise<PublicStats | null> {
  const db = await getDb();
  if (db.kind !== "memory") return null;
  const stats = await computePublicStats();
  await saveStats(stats);
  return stats;
}
