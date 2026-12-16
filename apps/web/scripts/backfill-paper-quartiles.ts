/**
 * Backfill `quartile` (via DOI -> Crossref/OpenAlex ISSN -> Clarivate JCR / Elsevier Scopus CiteScore),
 * `doiNormalized`, and `searchTokens` for existing papers in Firestore.
 *
 * Preview (0 writes):
 *   tsx --conditions=react-server --env-file-if-exists=.env.local scripts/backfill-paper-quartiles.ts --dry-run
 *
 * Apply:
 *   tsx --conditions=react-server --env-file-if-exists=.env.local scripts/backfill-paper-quartiles.ts --yes
 *
 * Options:
 *   --dry-run    Inspect resolved quartiles without modifying Firestore (default when --yes is omitted)
 *   --yes        Commit batched updates to Firestore
 *   --overwrite  Also re-resolve papers that already have `quartile` set
 *
 * Safe for homepage baseline stats: never alters `createdAt` or `publishedAt`.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { COLLECTIONS, normalizeDoi, type Paper, type PaperQuartile } from "@eee/schemas";
import { buildTextTokens } from "@eee/search";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

import {
  mergeDoiMetadata,
  normalizeIssn,
  parseClarivateQuartile,
  parseDoiWork,
  parseElsevierScopusQuartile,
  parseOpenAlexWork,
  type DoiLookupMetadata,
  type QuartileLookupResult,
} from "../src/features/papers/doi-parser";
import { arg, hasFlag, initAdmin } from "./_admin";

const FETCH_TIMEOUT_MS = 7_000;
const CONCURRENCY = 5;
const MAILTO = "mrsl.eee@iiuc.ac.bd";
const USER_AGENT = `MRSL-Portal-Backfill/1.0 (https://mrsl.iiuc.ac.bd; mailto:${MAILTO})`;

const CLARIVATE_API_KEY = process.env.CLARIVATE_API_KEY?.trim() || "";
const ELSEVIER_API_KEY = process.env.ELSEVIER_API_KEY?.trim() || "";
const ELSEVIER_INSTTOKEN = process.env.ELSEVIER_INSTTOKEN?.trim() || "";

async function fetchFromCrossref(doi: string): Promise<DoiLookupMetadata | null> {
  try {
    const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, {
      headers: { Accept: "application/json", "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { message?: unknown };
    return parseDoiWork(json?.message, doi);
  } catch {
    return null;
  }
}

async function fetchFromOpenAlex(doi: string): Promise<DoiLookupMetadata | null> {
  try {
    const url = `https://api.openalex.org/works/https://doi.org/${encodeURIComponent(doi)}?mailto=${encodeURIComponent(MAILTO)}`;
    const res = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    return parseOpenAlexWork((await res.json()) as unknown, doi);
  } catch {
    return null;
  }
}

async function fetchIssnsForDoi(doi: string): Promise<string[]> {
  const [cr, oa] = await Promise.allSettled([fetchFromCrossref(doi), fetchFromOpenAlex(doi)]);
  const merged = mergeDoiMetadata(
    cr.status === "fulfilled" ? cr.value : null,
    oa.status === "fulfilled" ? oa.value : null,
  );
  return merged?.issns ?? [];
}

async function fetchClarivateByIssn(issn: string): Promise<QuartileLookupResult | null> {
  if (!CLARIVATE_API_KEY) return null;
  try {
    const res = await fetch(
      `https://api.clarivate.com/apis/wos-journals/v1/journals?q=${encodeURIComponent(issn)}`,
      {
        headers: { Accept: "application/json", "X-ApiKey": CLARIVATE_API_KEY },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      },
    );
    if (!res.ok) return null;
    return parseClarivateQuartile((await res.json()) as unknown);
  } catch {
    return null;
  }
}

async function fetchElsevierByIssn(issn: string): Promise<QuartileLookupResult | null> {
  if (!ELSEVIER_API_KEY) return null;
  try {
    const headers: Record<string, string> = {
      Accept: "application/json",
      "X-ELS-APIKey": ELSEVIER_API_KEY,
    };
    if (ELSEVIER_INSTTOKEN) headers["X-ELS-Insttoken"] = ELSEVIER_INSTTOKEN;
    const res = await fetch(
      `https://api.elsevier.com/content/serial/title/issn/${encodeURIComponent(issn)}?view=CITESCORE`,
      {
        headers,
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      },
    );
    if (!res.ok) return null;
    return parseElsevierScopusQuartile((await res.json()) as unknown);
  } catch {
    return null;
  }
}

async function mapConcurrent<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, idx: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const i = cursor++;
      results[i] = await fn(items[i]!, i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

type PlanEntry = {
  paper: Paper;
  doiNormalized: string | null;
  issns: string[];
  resolved: QuartileLookupResult | null;
  nextQuartile: PaperQuartile | null;
  needsQuartileWrite: boolean;
  needsDoiNormWrite: boolean;
  reason: string;
};

async function main() {
  const apply = hasFlag("yes") && !hasFlag("dry-run");
  const overwrite = hasFlag("overwrite");

  // Without a quartile API key, still backfill `doiNormalized` (needed by the duplicate-DOI check).
  const quartileEnabled = Boolean(CLARIVATE_API_KEY || ELSEVIER_API_KEY);
  if (!quartileEnabled) {
    console.warn(
      "Neither CLARIVATE_API_KEY nor ELSEVIER_API_KEY is set: only `doiNormalized` will be backfilled.",
    );
  }

  const saPath = arg("service-account");
  let firestore;
  let project: string;
  if (saPath) {
    const absPath = resolve(process.cwd(), saPath);
    const sa = JSON.parse(readFileSync(absPath, "utf8")) as { project_id?: string };
    const app =
      getApps()[0] ??
      initializeApp({
        credential: cert(sa as Record<string, string>),
        projectId: sa.project_id,
      });
    firestore = getFirestore(app);
    firestore.settings({ ignoreUndefinedProperties: true });
    project = String(app.options.projectId ?? sa.project_id ?? "(unknown project)");
  } else {
    ({ firestore } = initAdmin());
    project =
      String(getApps()[0]?.options.projectId ?? "") ||
      process.env.FIREBASE_PROJECT_ID ||
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
      "(unknown project)";
  }

  console.info(
    `[backfill-quartiles] project=${project} mode=${apply ? "APPLY" : "DRY-RUN"} overwrite=${overwrite} providers=${
      [CLARIVATE_API_KEY ? "clarivate" : null, ELSEVIER_API_KEY ? "elsevier-scopus" : null]
        .filter(Boolean)
        .join("+") || "none (doiNormalized only)"
    }`,
  );

  const snap = await firestore.collection(COLLECTIONS.papers).get();
  const papers = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Paper);

  // Deduplicate ISSN quartile calls across all papers (each unique journal ISSN is queried once).
  const issnCache = new Map<string, Promise<QuartileLookupResult | null>>();
  let uniqueIssnApiCalls = 0;

  function resolveIssnOnce(issn: string): Promise<QuartileLookupResult | null> {
    const existing = issnCache.get(issn);
    if (existing) return existing;
    uniqueIssnApiCalls++;
    const promise = (async () => {
      const clarivate = await fetchClarivateByIssn(issn);
      if (clarivate) return clarivate;
      return fetchElsevierByIssn(issn);
    })();
    issnCache.set(issn, promise);
    return promise;
  }

  async function resolveQuartileForIssns(issns: string[]): Promise<QuartileLookupResult | null> {
    for (const raw of issns.slice(0, 2)) {
      const issn = normalizeIssn(raw);
      if (!issn) continue;
      const hit = await resolveIssnOnce(issn);
      if (hit) return hit;
    }
    return null;
  }

  const plan = await mapConcurrent(papers, CONCURRENCY, async (paper): Promise<PlanEntry> => {
    const doiNormalized = normalizeDoi(paper.doi);
    const needsDoiNormWrite = !!doiNormalized && paper.doiNormalized !== doiNormalized;

    if (paper.quartile && !overwrite) {
      return {
        paper,
        doiNormalized,
        issns: [],
        resolved: null,
        nextQuartile: paper.quartile,
        needsQuartileWrite: false,
        needsDoiNormWrite,
        reason: "already-set",
      };
    }

    if (!doiNormalized || !quartileEnabled) {
      return {
        paper,
        doiNormalized,
        issns: [],
        resolved: null,
        nextQuartile: paper.quartile ?? null,
        needsQuartileWrite: false,
        needsDoiNormWrite,
        reason: doiNormalized ? "quartile-skipped" : "no-doi",
      };
    }

    const issns = await fetchIssnsForDoi(doiNormalized);
    if (issns.length === 0) {
      return {
        paper,
        doiNormalized,
        issns,
        resolved: null,
        nextQuartile: paper.quartile ?? null,
        needsQuartileWrite: false,
        needsDoiNormWrite,
        reason: "no-issn",
      };
    }

    const resolved = await resolveQuartileForIssns(issns);
    if (!resolved) {
      return {
        paper,
        doiNormalized,
        issns,
        resolved: null,
        nextQuartile: paper.quartile ?? null,
        needsQuartileWrite: false,
        needsDoiNormWrite,
        reason: "not-indexed",
      };
    }

    const needsQuartileWrite = paper.quartile !== resolved.quartile;
    return {
      paper,
      doiNormalized,
      issns,
      resolved,
      nextQuartile: resolved.quartile,
      needsQuartileWrite,
      needsDoiNormWrite,
      reason: needsQuartileWrite ? "resolved" : "unchanged",
    };
  });

  const counts = {
    total: plan.length,
    Q1: 0,
    Q2: 0,
    Q3: 0,
    Q4: 0,
    scopus: 0,
    alreadySet: 0,
    noDoi: 0,
    noIssn: 0,
    notIndexed: 0,
    quartileSkipped: 0,
    quartileWrites: 0,
    doiNormWrites: 0,
  };

  for (const item of plan) {
    if (item.reason === "already-set") counts.alreadySet++;
    else if (item.reason === "no-doi") counts.noDoi++;
    else if (item.reason === "no-issn") counts.noIssn++;
    else if (item.reason === "not-indexed") counts.notIndexed++;
    else if (item.reason === "quartile-skipped") counts.quartileSkipped++;

    if (item.resolved) {
      counts[item.resolved.quartile]++;
    }
    if (item.needsQuartileWrite) counts.quartileWrites++;
    if (item.needsDoiNormWrite) counts.doiNormWrites++;
  }

  console.info("\n--- Summary ---");
  console.info(
    JSON.stringify(
      {
        ...counts,
        uniqueIssnsQueried: uniqueIssnApiCalls,
      },
      null,
      2,
    ),
  );

  const unresolved = plan.filter((p) => p.reason === "no-issn" || p.reason === "not-indexed");
  if (unresolved.length > 0) {
    console.info(`\n--- Unresolved (${unresolved.length}) ---`);
    for (const u of unresolved) {
      console.info(
        `  [${u.reason}] (${u.paper.year}, ${u.paper.type}) ${u.paper.venue ?? "—"} | DOI: ${u.doiNormalized ?? "—"} | "${u.paper.title.slice(0, 70)}"`,
      );
    }
  }

  const sampleResolved = plan.filter((p) => p.needsQuartileWrite).slice(0, 12);
  if (sampleResolved.length > 0) {
    console.info(
      `\n--- Sample resolved (first ${sampleResolved.length} of ${counts.quartileWrites}) ---`,
    );
    for (const r of sampleResolved) {
      const src = r.resolved?.source ? ` (${r.resolved.source})` : "";
      console.info(
        `  [${r.nextQuartile}${src}] (${r.paper.year}) ${r.paper.venue ?? "—"} | "${r.paper.title.slice(0, 65)}"`,
      );
    }
  }

  const toWrite = plan.filter((p) => p.needsQuartileWrite || p.needsDoiNormWrite);
  if (!apply) {
    console.info(
      `\n[DRY-RUN] ${toWrite.length} paper docs would be updated (${counts.quartileWrites} quartiles, ${counts.doiNormWrites} doiNormalized). Re-run with --yes to apply.`,
    );
    return;
  }

  const now = new Date().toISOString();
  let batch = firestore.batch();
  let ops = 0;
  let written = 0;

  for (const item of toWrite) {
    const p = item.paper;
    const ref = firestore.collection(COLLECTIONS.papers).doc(p.id);
    const update: Record<string, unknown> = { updatedAt: now };

    if (item.needsDoiNormWrite && item.doiNormalized) {
      update.doiNormalized = item.doiNormalized;
    }
    if (item.needsQuartileWrite && item.nextQuartile) {
      update.quartile = item.nextQuartile;
      const authorNames = Array.isArray(p.authorNames)
        ? p.authorNames
        : Array.isArray(p.authors)
          ? p.authors.map((a) => a.name)
          : [];
      const tags = Array.isArray(p.tags) ? p.tags : [];
      update.searchTokens = buildTextTokens(p.title, [
        p.venue ?? "",
        `scopus ${item.nextQuartile}`,
        ...authorNames,
        ...tags,
      ]);
    }

    batch.update(ref, update);
    written++;
    if (++ops === 400) {
      await batch.commit();
      batch = firestore.batch();
      ops = 0;
    }
  }
  if (ops > 0) await batch.commit();

  console.info(
    `\n[APPLIED] Updated ${written} papers (${counts.quartileWrites} quartiles, ${counts.doiNormWrites} doiNormalized) in ${project}.`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
