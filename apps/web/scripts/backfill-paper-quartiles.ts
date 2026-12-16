/**
 * Backfill journal quartiles for existing papers (DOI -> Crossref/OpenAlex ISSN), each index separately:
 *   - `isiQuartile` from Clarivate JCR (needs CLARIVATE_API_KEY)
 *   - `quartile` (Scopus) from Elsevier CiteScore of the paper's publication year (needs ELSEVIER_API_KEY)
 * plus `doiNormalized` (always) and `searchTokens`.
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
 *   --overwrite  Also re-resolve quartiles that are already set
 *
 * Safe for homepage baseline stats: never alters `createdAt` or `publishedAt`.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { COLLECTIONS, normalizeDoi, type Paper } from "@eee/schemas";
import { buildTextTokens } from "@eee/search";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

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

async function fetchClarivateByIssn(issn: string): Promise<IsiQuartileLookupResult | null> {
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

async function fetchElsevierByIssn(issn: string): Promise<CiteScoreYear[] | null> {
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
    return parseElsevierCiteScoreYears((await res.json()) as unknown);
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
  needsDoiNormWrite: boolean;
  /** New value to write, or undefined to leave the field alone. */
  isi?: IsiQuartileLookupResult;
  scopus?: QuartileLookupResult;
  reason: "no-doi" | "no-issn" | "already-set" | "resolved" | "not-indexed" | "quartile-skipped";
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

  // Each unique (index, ISSN) pair is queried once across all papers.
  const isiCache = new Map<string, Promise<IsiQuartileLookupResult | null>>();
  const scopusCache = new Map<string, Promise<CiteScoreYear[] | null>>();
  function once<T>(
    cache: Map<string, Promise<T | null>>,
    issn: string,
    fn: () => Promise<T | null>,
  ) {
    let hit = cache.get(issn);
    if (!hit) {
      hit = fn();
      cache.set(issn, hit);
    }
    return hit;
  }
  async function firstHit<T>(
    issns: string[],
    lookup: (issn: string) => Promise<T | null>,
  ): Promise<T | null> {
    for (const raw of issns.slice(0, 2)) {
      const issn = normalizeIssn(raw);
      if (!issn) continue;
      const hit = await lookup(issn);
      if (hit) return hit;
    }
    return null;
  }

  const plan = await mapConcurrent(papers, CONCURRENCY, async (paper): Promise<PlanEntry> => {
    const doiNormalized = normalizeDoi(paper.doi);
    const needsDoiNormWrite = !!doiNormalized && paper.doiNormalized !== doiNormalized;
    const base = { paper, doiNormalized, needsDoiNormWrite };
    if (!doiNormalized) return { ...base, reason: "no-doi" };
    if (!quartileEnabled) return { ...base, reason: "quartile-skipped" };

    const wantIsi = Boolean(CLARIVATE_API_KEY) && (overwrite || !paper.isiQuartile);
    const wantScopus = Boolean(ELSEVIER_API_KEY) && (overwrite || !paper.quartile);
    if (!wantIsi && !wantScopus) return { ...base, reason: "already-set" };

    const issns = await fetchIssnsForDoi(doiNormalized);
    if (issns.length === 0) return { ...base, reason: "no-issn" };

    const [isi, scopusYears] = await Promise.all([
      wantIsi ? firstHit(issns, (i) => once(isiCache, i, () => fetchClarivateByIssn(i))) : null,
      wantScopus
        ? firstHit(issns, (i) => once(scopusCache, i, () => fetchElsevierByIssn(i)))
        : null,
    ]);
    // Scopus quartile of the paper's publication year (nearest complete year when not ranked yet).
    const scopus = scopusYears ? pickScopusQuartile(scopusYears, paper.year) : null;
    const entry: PlanEntry = { ...base, reason: "not-indexed" };
    if (isi && isi.quartile !== paper.isiQuartile) entry.isi = isi;
    if (scopus && scopus.quartile !== paper.quartile) entry.scopus = scopus;
    if (isi || scopus) entry.reason = "resolved";
    return entry;
  });

  const counts = {
    total: plan.length,
    isi: { Q1: 0, Q2: 0, Q3: 0, Q4: 0 },
    scopus: { Q1: 0, Q2: 0, Q3: 0, Q4: 0, scopus: 0 },
    alreadySet: 0,
    noDoi: 0,
    noIssn: 0,
    notIndexed: 0,
    quartileSkipped: 0,
    isiWrites: 0,
    scopusWrites: 0,
    doiNormWrites: 0,
  };
  for (const item of plan) {
    if (item.reason === "already-set") counts.alreadySet++;
    else if (item.reason === "no-doi") counts.noDoi++;
    else if (item.reason === "no-issn") counts.noIssn++;
    else if (item.reason === "not-indexed") counts.notIndexed++;
    else if (item.reason === "quartile-skipped") counts.quartileSkipped++;
    if (item.isi) {
      counts.isi[item.isi.quartile]++;
      counts.isiWrites++;
    }
    if (item.scopus) {
      counts.scopus[item.scopus.quartile]++;
      counts.scopusWrites++;
    }
    if (item.needsDoiNormWrite) counts.doiNormWrites++;
  }

  console.info("\n--- Summary ---");
  console.info(
    JSON.stringify(
      { ...counts, uniqueIssnsQueried: { isi: isiCache.size, scopus: scopusCache.size } },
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

  const sampleResolved = plan.filter((p) => p.isi || p.scopus).slice(0, 12);
  if (sampleResolved.length > 0) {
    console.info(`\n--- Sample resolved (first ${sampleResolved.length}) ---`);
    for (const r of sampleResolved) {
      const parts = [
        r.isi ? `ISI ${r.isi.quartile} (${r.isi.source})` : null,
        r.scopus ? `Scopus ${r.scopus.quartile} (${r.scopus.source})` : null,
      ].filter(Boolean);
      console.info(
        `  [${parts.join(" | ")}] (${r.paper.year}) ${r.paper.venue ?? "—"} | "${r.paper.title.slice(0, 65)}"`,
      );
    }
  }

  const toWrite = plan.filter((p) => p.needsDoiNormWrite || p.isi || p.scopus);
  if (!apply) {
    console.info(
      `\n[DRY-RUN] ${toWrite.length} paper docs would be updated (${counts.isiWrites} ISI, ${counts.scopusWrites} Scopus, ${counts.doiNormWrites} doiNormalized). Re-run with --yes to apply.`,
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

    if (item.needsDoiNormWrite && item.doiNormalized) update.doiNormalized = item.doiNormalized;
    if (item.isi) update.isiQuartile = item.isi.quartile;
    if (item.scopus) update.quartile = item.scopus.quartile;
    if (item.isi || item.scopus) {
      const scopusQ = item.scopus?.quartile ?? p.quartile ?? null;
      const isiQ = item.isi?.quartile ?? p.isiQuartile ?? null;
      const authorNames = Array.isArray(p.authorNames)
        ? p.authorNames
        : Array.isArray(p.authors)
          ? p.authors.map((a) => a.name)
          : [];
      const tags = Array.isArray(p.tags) ? p.tags : [];
      update.searchTokens = buildTextTokens(p.title, [
        p.venue ?? "",
        scopusQ ? `scopus ${scopusQ}` : "",
        isiQ ? `isi ${isiQ}` : "",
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
    `\n[APPLIED] Updated ${written} papers (${counts.isiWrites} ISI, ${counts.scopusWrites} Scopus, ${counts.doiNormWrites} doiNormalized) in ${project}.`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
