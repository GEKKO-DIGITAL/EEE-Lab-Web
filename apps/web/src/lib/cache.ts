import "server-only";

import { cache } from "react";
import { unstable_cache } from "next/cache";

import { env } from "@/env";

/**
 * Shared cache tags for Next.js Data Cache (`unstable_cache` + `revalidateTag`).
 * Every write path invalidates the matching tag(s) so concurrent users see
 * fresh data immediately while steady-state reads stay off Firestore.
 */
export const CACHE_TAGS = {
  stats: "stats",
  settings: "settings",
  people: "people",
  peopleStudents: "people:students",
  peopleAlumni: "people:alumni",
  peopleTeachers: "people:teachers",
  peopleStaff: "people:staff",
  peopleLeadership: "people:leadership",
  peopleRoles: "people:roles",
  peopleBatches: "people:batches",
  papers: "papers",
  papersList: "papers:list",
  papersFeatured: "papers:featured",
  papersRecent: "papers:recent",
  papersYears: "papers:years",
  events: "events",
  eventsList: "events:list",
  eventsFeatured: "events:featured",
  news: "news",
  newsList: "news:list",
  newsPinned: "news:pinned",
  research: "research",
  projects: "projects",
  achievements: "achievements",
  achievementsList: "achievements:list",
  achievementsFeatured: "achievements:featured",
  gallery: "gallery",
  badges: "badges",
  zzzThings: "zzzThings",
} as const;

export type CacheTag = (typeof CACHE_TAGS)[keyof typeof CACHE_TAGS];

/** Per-entity cache tags so editing one record never busts unrelated collection caches. */
export const entityTag = {
  person: (slug: string) => `person:${slug}`,
  paper: (id: string) => `paper:${id}`,
  papersByAuthor: (personId: string) => `papers:author:${personId}`,
  news: (slug: string) => `news:${slug}`,
  event: (slug: string) => `event:${slug}`,
  research: (slug: string) => `research:${slug}`,
  album: (slug: string) => `album:${slug}`,
} as const;

/** Maps a person directory type to its narrow collection cache tag. */
export function personTypeTag(type: "student" | "alumni" | "teacher" | "staff"): CacheTag {
  switch (type) {
    case "student":
      return CACHE_TAGS.peopleStudents;
    case "alumni":
      return CACHE_TAGS.peopleAlumni;
    case "teacher":
      return CACHE_TAGS.peopleTeachers;
    case "staff":
      return CACHE_TAGS.peopleStaff;
  }
}

export const CACHE_TTL = {
  /** Slow-changing catalog data (people, papers, research, gallery, achievements, settings). Tag-invalidated immediately on write. */
  catalog: 3600,
  /** Rarely changing aggregate filter metadata (paper years, student/alumni batch chips). */
  facets: 3600,
  /** Frequently updated feeds (news, events, public stats). Tag-invalidated immediately on write. */
  feed: 600,
  /** Public search queries (prefix lookups shared across users). */
  search: 300,
  /** Admin sidebar badge counts (aggregate counts, tag-invalidated on queue changes). */
  badges: 60,
} as const;

/**
 * Quantize the current time to a fixed-size ISO bucket (default 5 minutes) so
 * time-bounded queries like `upcoming` / `past` events share a cache key across
 * concurrent users instead of busting cache every millisecond.
 */
export function timeBucketIso(bucketMs = 5 * 60 * 1000, nowMs = Date.now()): string {
  return new Date(Math.floor(nowMs / bucketMs) * bucketMs).toISOString();
}

/**
 * Wrap a public/shared read query with two layers of caching:
 * 1. Next.js Data Cache (`unstable_cache`) — shared across requests & concurrent users,
 *    invalidated immediately via `revalidateTag(...)` and bounded by `revalidate` TTL.
 * 2. React `cache()` — deduplicates identical calls within a single SSR render (e.g.
 *    `generateMetadata` + page body, or Hero + CommunitySection both reading students).
 *
 * In `DATA_SOURCE=memory` mode (tests & local fixture dev), bypasses `unstable_cache` so
 * in-memory mutations are immediately visible without Next.js cache state.
 *
 * IMPORTANT:
 * - Pass primitive arguments (not inline object literals) so `React.cache` and
 *   `unstable_cache` produce stable cache keys.
 * - Return values must be JSON-serializable (no `Map`, `Set`, or `Date` instances).
 * - Never wrap private per-user mutable reads or admin edit-form reads.
 */
export function cachedRead<Args extends unknown[], Result>(
  keyParts: string[],
  fn: (...args: Args) => Promise<Result>,
  opts: { tags: readonly string[] | ((...args: Args) => readonly string[]); revalidate: number },
): (...args: Args) => Promise<Result> {
  if (typeof opts.tags === "function") {
    const resolveTags = opts.tags;
    return cache((...args: Args) => {
      if (env.DATA_SOURCE === "memory") return fn(...args);
      const argKeys = args.map((a) => String(a));
      const dynamicCached = unstable_cache(() => fn(...args), [...keyParts, ...argKeys], {
        tags: [...resolveTags(...args)],
        revalidate: opts.revalidate,
      });
      return dynamicCached();
    });
  }
  const acrossRequests = unstable_cache(fn, keyParts, {
    tags: [...opts.tags],
    revalidate: opts.revalidate,
  });
  return cache((...args: Args) =>
    env.DATA_SOURCE === "memory" ? fn(...args) : acrossRequests(...args),
  );
}
