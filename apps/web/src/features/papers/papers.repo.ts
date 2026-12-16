import "server-only";

import { queryTokens } from "@eee/search";
import {
  COLLECTIONS,
  isPaperOnAuthorProfile,
  normalizeDoi,
  type Page,
  type Paper,
  type PaperPublic,
  type PaperType,
  type PublishStatus,
} from "@eee/schemas";

import { CACHE_TAGS, CACHE_TTL, cachedRead, entityTag } from "@/lib/cache";
import { cursorFor, getDb, pageSpec, toPage, type OrderBy, type Where } from "@/lib/db";

export type PapersListParams = {
  year?: number | null;
  type?: PaperType | null;
  researchAreaId?: string | null;
  authorId?: string | null;
  q?: string | null;
  limit: number;
  cursor?: string | null;
  /** Staff listing: include non-published. */
  status?: PublishStatus | "all";
  createdBy?: string | null;
  /** Public MRSL archive: exclude papers explicitly marked `mrslAffiliated === false`. */
  mrslOnly?: boolean;
};

const ORDER: OrderBy[] = [
  ["year", "desc"],
  ["createdAt", "desc"],
];
/** Admin "All" (no status equality) — single-field order avoids a missing year+createdAt composite. */
const ORDER_ALL: OrderBy[] = [["createdAt", "desc"]];

async function col() {
  const db = await getDb();
  return db.collection<Paper>(COLLECTIONS.papers);
}

export function toPaperPublic(p: Paper): PaperPublic {
  const {
    searchTokens: _s,
    titleLower: _t,
    tenantId: _te,
    createdBy: _c,
    doiNormalized: _dn,
    profileAuthorIds: _pa,
    pdfPath,
    ...rest
  } = p;
  return { ...rest, hasPdf: !!pdfPath };
}

function isMrslPaper(p: Pick<Paper, "mrslAffiliated">): boolean {
  return p.mrslAffiliated !== false;
}

async function runListPapers(params: PapersListParams): Promise<Page<PaperPublic>> {
  const c = await col();
  const where: Where[] = [];
  const status = params.status ?? "published";
  if (status !== "all") where.push(["status", "==", status]);
  if (params.year) where.push(["year", "==", params.year]);
  if (params.type) where.push(["type", "==", params.type]);
  if (params.createdBy) where.push(["createdBy", "==", params.createdBy]);
  const order = status === "all" && !params.createdBy ? ORDER_ALL : ORDER;
  const mrslOnly =
    params.mrslOnly ?? (status === "published" && !params.authorId && !params.createdBy);
  // Author-scoped public listings respect each co-author's profile opt-in (`profileAuthorIds`).
  // The search path ignores `authorId`, so the opt-in filter only applies without `q`.
  const profileAuthorId =
    status === "published" && !params.q?.trim() ? (params.authorId ?? null) : null;
  const keep = (r: Paper) =>
    (!mrslOnly || isMrslPaper(r)) &&
    (!profileAuthorId || isPaperOnAuthorProfile(r, profileAuthorId));

  async function queryFiltered(
    baseWhere: Where[],
    limit: number,
    initialCursor?: string | null,
  ): Promise<Paper[]> {
    if (!mrslOnly && !profileAuthorId) {
      return c.query(pageSpec({ where: baseWhere, orderBy: order }, limit, initialCursor));
    }
    const collected: Paper[] = [];
    let cur = initialCursor ?? null;
    const batchSize = Math.min(Math.max(limit * 2, 24), 100);
    for (let round = 0; round < 5 && collected.length <= limit; round++) {
      const raw = await c.query(pageSpec({ where: baseWhere, orderBy: order }, batchSize, cur));
      for (const r of raw) {
        if (keep(r)) collected.push(r);
        if (collected.length > limit) break;
      }
      if (raw.length <= batchSize) break;
      const lastRaw = raw[batchSize - 1];
      if (!lastRaw) break;
      cur = cursorFor(lastRaw, order);
    }
    return collected;
  }

  // Only one array-contains per query: search > author > research area.
  if (params.q && params.q.trim()) {
    const { primary, fallback } = queryTokens(params.q);
    let rows = await queryFiltered(
      [...where, ["searchTokens", "array-contains", primary]],
      params.limit,
      params.cursor,
    );
    if (rows.length === 0 && fallback && !params.cursor) {
      rows = await queryFiltered(
        [...where, ["searchTokens", "array-contains", fallback]],
        params.limit,
        null,
      );
    }
    return toPage(rows, params.limit, order, toPaperPublic);
  }
  if (params.authorId) where.push(["authorIds", "array-contains", params.authorId]);
  else if (params.researchAreaId)
    where.push(["researchAreaIds", "array-contains", params.researchAreaId]);

  const rows = await queryFiltered(where, params.limit, params.cursor);
  return toPage(rows, params.limit, order, toPaperPublic);
}

const listPublishedPapersCached = cachedRead(
  ["papers-list-published"],
  async (
    year: number,
    type: string,
    researchAreaId: string,
    authorId: string,
    q: string,
    limit: number,
    cursor: string,
    mrslOnly: boolean,
  ): Promise<Page<PaperPublic>> =>
    runListPapers({
      status: "published",
      year: year || null,
      type: (type || null) as PaperType | null,
      researchAreaId: researchAreaId || null,
      authorId: authorId || null,
      q: q || null,
      limit,
      cursor: cursor || null,
      mrslOnly,
    }),
  { tags: [CACHE_TAGS.papers, CACHE_TAGS.papersList], revalidate: CACHE_TTL.catalog },
);

export async function listPapers(params: PapersListParams): Promise<Page<PaperPublic>> {
  const status = params.status ?? "published";
  if (status === "published" && !params.createdBy) {
    const mrslOnly = params.mrslOnly ?? !params.authorId;
    return listPublishedPapersCached(
      params.year ?? 0,
      params.type ?? "",
      params.researchAreaId ?? "",
      params.authorId ?? "",
      params.q?.trim() ?? "",
      params.limit,
      params.cursor ?? "",
      mrslOnly,
    );
  }
  return runListPapers(params);
}

export async function getPaper(id: string): Promise<Paper | null> {
  return (await col()).get(id);
}

const getPaperCachedById = cachedRead(
  ["papers-by-id"],
  async (id: string): Promise<Paper | null> => (await col()).get(id),
  { tags: (id) => [CACHE_TAGS.papers, entityTag.paper(id)], revalidate: CACHE_TTL.catalog },
);

/** Cached single-paper lookup for public detail pages (admin editors use uncached `getPaper`). */
export async function getPaperCached(id: string): Promise<Paper | null> {
  return getPaperCachedById(id);
}

const listFeaturedPapersCached = cachedRead(
  ["papers-featured"],
  async (limit: number): Promise<PaperPublic[]> => {
    const c = await col();
    const rows = await c.query({
      where: [
        ["status", "==", "published"],
        ["featured", "==", true],
      ],
      orderBy: ORDER,
      limit: Math.max(limit * 3, 12),
    });
    return rows.filter(isMrslPaper).slice(0, limit).map(toPaperPublic);
  },
  { tags: [CACHE_TAGS.papers, CACHE_TAGS.papersFeatured], revalidate: CACHE_TTL.catalog },
);

export async function listFeaturedPapers(limit = 4): Promise<PaperPublic[]> {
  return listFeaturedPapersCached(limit);
}

const listRecentPapersCached = cachedRead(
  ["papers-recent"],
  async (limit: number): Promise<PaperPublic[]> => {
    const c = await col();
    const rows = await c.query({
      where: [["status", "==", "published"]],
      orderBy: ORDER,
      limit: Math.max(limit * 3, 18),
    });
    return rows.filter(isMrslPaper).slice(0, limit).map(toPaperPublic);
  },
  { tags: [CACHE_TAGS.papers, CACHE_TAGS.papersRecent], revalidate: CACHE_TTL.catalog },
);

export async function listRecentPapers(limit = 6): Promise<PaperPublic[]> {
  return listRecentPapersCached(limit);
}

/** Single-field equality check (0 composite indexes, 1 read) to prevent duplicate DOIs. */
export async function findPaperByNormalizedDoi(rawDoi: string): Promise<Paper | null> {
  const norm = normalizeDoi(rawDoi);
  if (!norm) return null;
  const c = await col();
  const rows = await c.query({
    where: [["doiNormalized", "==", norm]],
    limit: 1,
  });
  return rows[0] ?? null;
}

const listPapersByAuthorCached = cachedRead(
  ["papers-by-author"],
  async (personId: string, limit: number): Promise<PaperPublic[]> => {
    const c = await col();
    const rows = await c.query({
      where: [
        ["status", "==", "published"],
        ["authorIds", "array-contains", personId],
      ],
      orderBy: ORDER,
      limit: Math.min(Math.max(limit * 2, 50), 200),
    });
    return rows
      .filter((p) => isPaperOnAuthorProfile(p, personId))
      .slice(0, limit)
      .map(toPaperPublic);
  },
  {
    tags: (personId) => [CACHE_TAGS.papers, entityTag.papersByAuthor(personId)],
    revalidate: CACHE_TTL.catalog,
  },
);

export async function listPapersByAuthor(personId: string, limit = 50): Promise<PaperPublic[]> {
  return listPapersByAuthorCached(personId, limit);
}

/** Staff view: every paper a person co-authored, any status. */
export async function listPapersForAuthorAll(personId: string, limit = 100): Promise<Paper[]> {
  const c = await col();
  return c.query({ where: [["authorIds", "array-contains", personId]], orderBy: ORDER, limit });
}

const listPaperYearsCached = cachedRead(
  ["papers-years"],
  async (): Promise<number[]> => {
    const c = await col();
    const rows = await c.query({
      where: [["status", "==", "published"]],
      orderBy: [["year", "desc"]],
      limit: 400,
    });
    return [...new Set(rows.filter(isMrslPaper).map((r) => r.year))];
  },
  { tags: [CACHE_TAGS.papers, CACHE_TAGS.papersYears], revalidate: CACHE_TTL.facets },
);

/** Distinct years present among published papers (bounded scan, cached across requests). */
export async function listPaperYears(): Promise<number[]> {
  return listPaperYearsCached();
}

export type QuartileTally = {
  q1: number;
  q2: number;
  q3: number;
  q4: number;
  /** Papers counted in this index (all quartiles, plus Scopus indexed-only). */
  total: number;
};

export type HeroPublicationMetrics = {
  totalPapers: number;
  year: number;
  yearPapers: number;
  /** ISI / Web of Science (`isiQuartile`). */
  isi: QuartileTally;
  /** Scopus (`quartile`); `indexedOnly` = in Scopus without a quartile. */
  scopus: QuartileTally & { indexedOnly: number };
};

/**
 * Historical MRSL publication baseline as of 2026-12-16 00:04 (+06:00).
 * The Q1/Q2 split was recorded once and holds for both ISI and Scopus, so it seeds both tallies.
 * Published MRSL-affiliated papers added on or after `cutoffIso` increment live on top of these totals.
 */
const HERO_PAPER_BASELINE = {
  cutoffIso: "2026-12-15T18:04:00.000Z",
  totalPapers: 80,
  year: 2026,
  yearPapers: 32,
  q1: 15,
  q2: 17,
} as const;

function baselineTally(): QuartileTally {
  const { q1, q2 } = HERO_PAPER_BASELINE;
  return { q1, q2, q3: 0, q4: 0, total: q1 + q2 };
}

function countQuartile(t: QuartileTally, q: "Q1" | "Q2" | "Q3" | "Q4") {
  if (q === "Q1") t.q1 += 1;
  else if (q === "Q2") t.q2 += 1;
  else if (q === "Q3") t.q3 += 1;
  else t.q4 += 1;
  t.total += 1;
}

const getHeroPublicationStatsCached = cachedRead(
  ["papers-hero-stats-v2"],
  async (year: number): Promise<HeroPublicationMetrics> => {
    const c = await col();
    const rows = await c.query({
      where: [["status", "==", "published"]],
      limit: 1000,
    });
    let totalPapers: number = HERO_PAPER_BASELINE.totalPapers;
    let yearPapers: number = year === HERO_PAPER_BASELINE.year ? HERO_PAPER_BASELINE.yearPapers : 0;
    const isi = baselineTally();
    const scopus = { ...baselineTally(), indexedOnly: 0 };
    for (const r of rows) {
      if (!isMrslPaper(r)) continue;
      const effectiveAt = r.publishedAt ?? r.createdAt;
      if (effectiveAt < HERO_PAPER_BASELINE.cutoffIso) continue;
      totalPapers += 1;
      if (r.year === year) yearPapers += 1;
      if (r.isiQuartile) countQuartile(isi, r.isiQuartile);
      if (r.quartile === "scopus") {
        scopus.indexedOnly += 1;
        scopus.total += 1;
      } else if (r.quartile) {
        countQuartile(scopus, r.quartile);
      }
    }
    return { totalPapers, year, yearPapers, isi, scopus };
  },
  { tags: [CACHE_TAGS.papers, CACHE_TAGS.stats], revalidate: CACHE_TTL.catalog },
);

/** Live published MRSL publication totals & quartile breakdown (cached; 0 new indexes). */
export async function getHeroPublicationStats(year: number): Promise<HeroPublicationMetrics> {
  return getHeroPublicationStatsCached(year);
}

/** Cheap aggregate for the Papers sidebar badge (submitted for admin review). */
export async function countPapersInReview(): Promise<number> {
  const c = await col();
  return c.count({ where: [["status", "==", "review"]] });
}

export async function savePaper(p: Paper) {
  await (await col()).set(p.id, p);
}
export async function updatePaper(id: string, data: Partial<Paper>) {
  const db = await getDb();
  await (await col()).update(id, { ...data, updatedAt: db.now() });
}
export async function deletePaper(id: string) {
  await (await col()).delete(id);
}
