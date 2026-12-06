import "server-only";

import { atLeast, isMember, isPublicRouteDisabled, isRouteDisabled, type Role } from "@eee/rbac";
import { queryTokens, type SearchDocType } from "@eee/search";
import { COLLECTIONS, type SearchDoc, type SearchHit } from "@eee/schemas";

import { getDb, type Where } from "@/lib/db";

export type SearchGroup = { type: SearchDocType; hits: (SearchHit & { id: string })[] };

export type SearchParams = {
  q: string;
  /** Restrict to a single doc type; omit for all. */
  type?: SearchDocType | null;
  role?: Role | null;
  limit?: number;
};

/** Which visibility buckets a viewer may see. */
export function visibilityFor(role: Role | null | undefined): SearchDoc["visibility"][] {
  if (atLeast(role ?? "pending", "admin")) return ["public", "members", "staff"];
  if (isMember(role)) return ["public", "members"];
  return ["public"];
}

function col() {
  return getDb().then((db) => db.collection<SearchDoc>(COLLECTIONS.searchDocs));
}

/**
 * Prefix search over the unified `searchDocs` index.
 * One `array-contains` + one `in` + orderBy rank: all expressible as a single
 * Firestore composite index (tokens ASC, visibility ASC, rank DESC).
 * Falls back to the longest word when the full phrase has no hits.
 */
export async function searchDocs(params: SearchParams): Promise<(SearchHit & { id: string })[]> {
  const q = params.q.trim();
  if (q.length < 2) return [];
  const limit = Math.min(params.limit ?? 20, 50);
  const { primary, fallback } = queryTokens(q);
  const c = await col();
  const base: Where[] = [["visibility", "in", visibilityFor(params.role)]];
  if (params.type) base.push(["type", "==", params.type]);

  const run = (token: string) =>
    c.query({
      where: [...base, ["tokens", "array-contains", token]],
      orderBy: [["rank", "desc"]],
      limit,
    });

  let rows = await run(primary);
  if (rows.length === 0 && fallback) rows = await run(fallback);
  // Never surface hits that point into a switched-off section.
  const live = rows.filter((r) => !isPublicRouteDisabled(r.href) && !isRouteDisabled(r.href));
  return live.map((r) => ({
    id: r.id,
    type: r.type,
    title: r.title,
    subtitle: r.subtitle,
    href: r.href,
  }));
}

/** Group hits by type, preserving rank order within each group. */
export function groupHits(hits: (SearchHit & { id: string })[]): SearchGroup[] {
  const map = new Map<SearchDocType, SearchGroup>();
  for (const h of hits) {
    const g = map.get(h.type) ?? { type: h.type, hits: [] };
    g.hits.push(h);
    map.set(h.type, g);
  }
  return [...map.values()];
}

/** Write-side helper: upsert or remove a search doc. Used by admin mutations and Functions. */
export async function upsertSearchDoc(doc: SearchDoc | null, idIfNull?: string) {
  const c = await col();
  if (doc) await c.set(doc.id, doc);
  else if (idIfNull) await c.delete(idIfNull);
}
