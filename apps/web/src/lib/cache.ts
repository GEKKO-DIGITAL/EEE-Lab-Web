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
  papers: "papers",
  events: "events",
  news: "news",
  research: "research",
  projects: "projects",
  achievements: "achievements",
  gallery: "gallery",
  badges: "badges",
  zzzThings: "zzzThings",
} as const;

export type CacheTag = (typeof CACHE_TAGS)[keyof typeof CACHE_TAGS];

export const CACHE_TTL = {
  /** Slow-changing catalog data (people, papers, research, gallery, achievements, settings). */
  catalog: 600,
  /** Frequently updated feeds (news, events, public stats). */
  feed: 300,
  /** Public search queries (prefix lookups shared across users). */
  search: 60,
  /** Admin sidebar badge counts (aggregate counts, tag-invalidated on queue changes). */
  badges: 30,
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
  opts: { tags: readonly CacheTag[]; revalidate: number },
): (...args: Args) => Promise<Result> {
  const acrossRequests = unstable_cache(fn, keyParts, {
    tags: [...opts.tags],
    revalidate: opts.revalidate,
  });
  return cache((...args: Args) =>
    env.DATA_SOURCE === "memory" ? fn(...args) : acrossRequests(...args),
  );
}
