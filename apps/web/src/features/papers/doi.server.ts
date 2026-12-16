import "server-only";

import { normalizeDoi } from "@eee/schemas";

import { env } from "@/env";
import { cachedRead } from "@/lib/cache";

import {
  mergeDoiMetadata,
  normalizeIssn,
  parseClarivateQuartile,
  parseDoiWork,
  parseElsevierCiteScoreYears,
  parseOpenAlexWork,
  pickScopusQuartile,
  type CiteScoreYear,
  type DoiLookupMetadata,
  type IsiQuartileLookupResult,
} from "./doi-parser";

const FETCH_TIMEOUT_MS = 5_000;
const MAILTO = "mrsl.eee@iiuc.ac.bd";
const USER_AGENT = `MRSL-Portal/1.0 (https://mrsl.iiuc.ac.bd; mailto:${MAILTO})`;
/** Journal quartiles only update once per year; 30-day per-ISSN caching minimizes API calls. */
const ISSN_CACHE_SECONDS = 30 * 24 * 60 * 60;

class DoiNotFoundError extends Error {
  constructor() {
    super("DOI metadata not found");
  }
}

class IssnQuartileMissError extends Error {
  constructor() {
    super("ISSN quartile not resolved");
  }
}

async function fetchFromCrossref(doi: string): Promise<DoiLookupMetadata | null> {
  const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, {
    headers: {
      Accept: "application/json",
      "User-Agent": USER_AGENT,
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    cache: "no-store",
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { message?: unknown };
  return parseDoiWork(json?.message, doi);
}

async function fetchFromOpenAlex(doi: string): Promise<DoiLookupMetadata | null> {
  const url = `https://api.openalex.org/works/https://doi.org/${encodeURIComponent(doi)}?mailto=${encodeURIComponent(MAILTO)}`;
  const res = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": USER_AGENT,
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    cache: "no-store",
  });
  if (!res.ok) return null;
  const json = (await res.json()) as unknown;
  return parseOpenAlexWork(json, doi);
}

async function fetchFromDoiOrg(doi: string): Promise<DoiLookupMetadata | null> {
  const res = await fetch(`https://doi.org/${encodeURIComponent(doi)}`, {
    headers: {
      Accept: "application/vnd.citationstyles.csl+json",
      "User-Agent": USER_AGENT,
    },
    redirect: "follow",
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    cache: "no-store",
  });
  if (!res.ok) return null;
  const json = (await res.json()) as unknown;
  return parseDoiWork(json, doi);
}

async function fetchClarivateByIssn(issn: string): Promise<IsiQuartileLookupResult | null> {
  if (!env.CLARIVATE_API_KEY) return null;
  const res = await fetch(
    `https://api.clarivate.com/apis/wos-journals/v1/journals?q=${encodeURIComponent(issn)}`,
    {
      headers: {
        Accept: "application/json",
        "X-ApiKey": env.CLARIVATE_API_KEY,
      },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      cache: "no-store",
    },
  );
  if (!res.ok) return null;
  return parseClarivateQuartile((await res.json()) as unknown);
}

async function fetchElsevierCiteScoreYears(issn: string): Promise<CiteScoreYear[] | null> {
  if (!env.ELSEVIER_API_KEY) return null;
  const headers: Record<string, string> = {
    Accept: "application/json",
    "X-ELS-APIKey": env.ELSEVIER_API_KEY,
  };
  if (env.ELSEVIER_INSTTOKEN) headers["X-ELS-Insttoken"] = env.ELSEVIER_INSTTOKEN;

  const res = await fetch(
    `https://api.elsevier.com/content/serial/title/issn/${encodeURIComponent(issn)}?view=CITESCORE`,
    {
      headers,
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      cache: "no-store",
    },
  );
  if (!res.ok) return null;
  return parseElsevierCiteScoreYears((await res.json()) as unknown);
}

/**
 * Resolves journal quartiles by ISSN, one cache per index (30 days; quartiles change yearly).
 * ISI and Scopus are separate rankings, so each is looked up independently:
 * - ISI: Clarivate Web of Science Journals API (JCR JIF quartile)
 * - Scopus: Elsevier Serial Title API (CiteScore percentile of the paper's publication year -> Q1–Q4,
 *   or indexed only)
 * Both throw on a miss so temporary errors or missing keys are never negative-cached.
 */
const lookupIsiQuartileCached = cachedRead(
  ["issn-quartile-isi"],
  async (issn: string): Promise<IsiQuartileLookupResult> => {
    const hit = await fetchClarivateByIssn(issn);
    if (!hit) throw new IssnQuartileMissError();
    return hit;
  },
  { tags: ["issn-quartile"], revalidate: ISSN_CACHE_SECONDS },
);

/** Whole CiteScore history per ISSN; the paper's publication year is picked from it per lookup. */
const lookupScopusYearsCached = cachedRead(
  ["issn-citescore-years"],
  async (issn: string): Promise<CiteScoreYear[]> => {
    const hit = await fetchElsevierCiteScoreYears(issn);
    if (!hit) throw new IssnQuartileMissError();
    return hit;
  },
  { tags: ["issn-quartile"], revalidate: ISSN_CACHE_SECONDS },
);

/** First ISSN (print or electronic) that resolves wins; null when none does. */
async function firstIssnHit<T>(
  issns: readonly string[],
  lookup: (issn: string) => Promise<T>,
): Promise<T | null> {
  for (const raw of issns.slice(0, 2)) {
    const issn = normalizeIssn(raw);
    if (!issn) continue;
    try {
      return await lookup(issn);
    } catch {
      // try next ISSN
    }
  }
  return null;
}

/**
 * Queries Crossref and OpenAlex in parallel (same latency as a single lookup, higher abstract fill
 * rate for IEEE/Elsevier), falling back to doi.org CSL-JSON only if both miss.
 * Throws on total miss so `unstable_cache` never caches temporary failures for 24h.
 */
const lookupDoiCached = cachedRead(
  ["doi-metadata"],
  async (normalizedDoi: string): Promise<DoiLookupMetadata> => {
    const [crossrefRes, openAlexRes] = await Promise.allSettled([
      fetchFromCrossref(normalizedDoi),
      fetchFromOpenAlex(normalizedDoi),
    ]);
    const crossref = crossrefRes.status === "fulfilled" ? crossrefRes.value : null;
    const openAlex = openAlexRes.status === "fulfilled" ? openAlexRes.value : null;

    const merged = mergeDoiMetadata(crossref, openAlex);
    if (merged) return merged;

    try {
      const doiOrg = await fetchFromDoiOrg(normalizedDoi);
      if (doiOrg) return doiOrg;
    } catch {
      // ignore and throw sentinel below
    }

    throw new DoiNotFoundError();
  },
  { tags: ["doi-metadata"], revalidate: 86_400 },
);

/** Fetch bibliographic metadata for a validated DOI (+ 30d-cached ISSN quartile when keys are configured). */
export async function lookupDoiMetadata(rawDoi: string): Promise<DoiLookupMetadata | null> {
  const normalized = normalizeDoi(rawDoi);
  if (!normalized) return null;
  let metadata: DoiLookupMetadata;
  try {
    metadata = await lookupDoiCached(normalized);
  } catch (err) {
    if (err instanceof DoiNotFoundError) return null;
    return null;
  }

  if (metadata.issns.length === 0) return metadata;
  const [isi, scopusYears] = await Promise.all([
    env.CLARIVATE_API_KEY && !metadata.isiQuartile
      ? firstIssnHit(metadata.issns, lookupIsiQuartileCached)
      : null,
    env.ELSEVIER_API_KEY && !metadata.quartile
      ? firstIssnHit(metadata.issns, lookupScopusYearsCached)
      : null,
  ]);
  const scopus = scopusYears ? pickScopusQuartile(scopusYears, metadata.year) : null;
  return {
    ...metadata,
    ...(isi ? { isiQuartile: isi.quartile, isiQuartileSource: isi.source } : {}),
    ...(scopus ? { quartile: scopus.quartile, quartileSource: scopus.source } : {}),
  };
}
