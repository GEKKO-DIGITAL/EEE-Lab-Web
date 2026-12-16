import { normalizeDoi, type IsiQuartile, type PaperQuartile, type PaperType } from "@eee/schemas";

export type DoiLookupMetadata = {
  doi: string;
  doiNormalized: string;
  title: string;
  year: number | null;
  venue: string;
  type: PaperType;
  abstract: string;
  externalUrl: string;
  authors: string[];
  issns: string[];
  /** Scopus quartile (CiteScore), or `scopus` for indexed without a quartile. */
  quartile?: PaperQuartile | null;
  quartileSource?: string | null;
  /** ISI / Web of Science quartile (Clarivate JCR). */
  isiQuartile?: IsiQuartile | null;
  isiQuartileSource?: string | null;
};

/** Scopus lookup result (Elsevier Serial Title API). */
export type QuartileLookupResult = {
  quartile: PaperQuartile;
  source: string;
};

/** ISI lookup result (Clarivate Web of Science Journals API). */
export type IsiQuartileLookupResult = {
  quartile: IsiQuartile;
  source: string;
};

type RawAuthor = {
  given?: unknown;
  family?: unknown;
  name?: unknown;
  literal?: unknown;
};

type RawDate = {
  "date-parts"?: unknown;
};

type RawWork = {
  DOI?: unknown;
  ISSN?: unknown;
  title?: unknown;
  "container-title"?: unknown;
  "short-container-title"?: unknown;
  publisher?: unknown;
  type?: unknown;
  abstract?: unknown;
  URL?: unknown;
  author?: unknown;
  published?: RawDate;
  "published-print"?: RawDate;
  "published-online"?: RawDate;
  issued?: RawDate;
  created?: RawDate;
};

function firstString(val: unknown): string {
  if (typeof val === "string") return val.trim();
  if (Array.isArray(val)) {
    for (const item of val) {
      if (typeof item === "string" && item.trim()) return item.trim();
    }
  }
  return "";
}

/** Strip JATS / XML / HTML tags and normalize whitespace from Crossref abstracts. */
export function stripXmlTags(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/^\s*abstract\s*:?\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractYear(work: RawWork): number | null {
  const candidates = [
    work["published-print"],
    work["published-online"],
    work.published,
    work.issued,
    work.created,
  ];
  for (const c of candidates) {
    const parts = c?.["date-parts"];
    if (Array.isArray(parts) && Array.isArray(parts[0]) && typeof parts[0][0] === "number") {
      const y = parts[0][0];
      if (Number.isInteger(y) && y >= 1950 && y <= 2100) return y;
    }
  }
  return null;
}

function mapPaperType(rawType: string): PaperType {
  const t = rawType.toLowerCase();
  if (t.includes("proceedings") || t.includes("conference") || t === "paper-conference") {
    return "conference";
  }
  if (t.includes("book-chapter") || t === "chapter" || t === "book-part") {
    return "book-chapter";
  }
  if (t.includes("dissertation") || t.includes("thesis")) {
    return "thesis";
  }
  if (t.includes("posted-content") || t.includes("preprint")) {
    return "preprint";
  }
  if (t.includes("patent")) {
    return "patent";
  }
  return "journal";
}

function extractAuthors(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const names: string[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const a = item as RawAuthor;
    const given = typeof a.given === "string" ? a.given.trim() : "";
    const family = typeof a.family === "string" ? a.family.trim() : "";
    const literal =
      typeof a.literal === "string"
        ? a.literal.trim()
        : typeof a.name === "string"
          ? a.name.trim()
          : "";
    const full = [given, family].filter(Boolean).join(" ").trim() || literal;
    if (full) names.push(full.slice(0, 120));
    if (names.length >= 30) break;
  }
  return names;
}

/** Validate and normalize an ISSN to canonical `XXXX-XXXX` uppercase form. */
export function normalizeIssn(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw
    .trim()
    .toUpperCase()
    .replace(/[^0-9X]/g, "");
  if (!/^\d{7}[\dX]$/.test(digits)) return null;
  return `${digits.slice(0, 4)}-${digits.slice(4)}`;
}

function extractIssns(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [];
  const out: string[] = [];
  for (const item of list) {
    if (typeof item !== "string") continue;
    const norm = normalizeIssn(item);
    if (norm && !out.includes(norm)) out.push(norm);
    if (out.length >= 4) break;
  }
  return out;
}

/** Pure parser shared by Crossref JSON and doi.org CSL-JSON responses. */
export function parseDoiWork(raw: unknown, normalizedDoi: string): DoiLookupMetadata | null {
  if (!raw || typeof raw !== "object") return null;
  const work = raw as RawWork;
  const title = stripXmlTags(firstString(work.title)).slice(0, 300);
  if (!title) return null;

  const doiRaw = firstString(work.DOI);
  const doi = normalizeDoi(doiRaw) ? doiRaw : normalizedDoi;
  const venue = (
    firstString(work["container-title"]) ||
    firstString(work["short-container-title"]) ||
    firstString(work.publisher)
  ).slice(0, 200);
  const abstract = stripXmlTags(firstString(work.abstract)).slice(0, 5000);
  const rawUrl = firstString(work.URL);
  const externalUrl = /^https?:\/\//i.test(rawUrl)
    ? rawUrl.slice(0, 500)
    : `https://doi.org/${doi}`;

  return {
    doi,
    doiNormalized: normalizedDoi,
    title,
    year: extractYear(work),
    venue,
    type: mapPaperType(firstString(work.type)),
    abstract,
    externalUrl,
    authors: extractAuthors(work.author),
    issns: extractIssns(work.ISSN),
  };
}

/** Reconstruct plain-text abstract from OpenAlex's inverted index (`{ word: [pos, ...] }`). */
export function reconstructOpenAlexAbstract(raw: unknown): string {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return "";
  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length === 0) return "";
  let maxPos = -1;
  for (const [, positions] of entries) {
    if (!Array.isArray(positions)) continue;
    for (const p of positions) {
      if (typeof p === "number" && Number.isInteger(p) && p >= 0 && p < 4000 && p > maxPos) {
        maxPos = p;
      }
    }
  }
  if (maxPos < 0) return "";
  const words = new Array<string>(maxPos + 1).fill("");
  for (const [word, positions] of entries) {
    if (!Array.isArray(positions)) continue;
    for (const p of positions) {
      if (typeof p === "number" && Number.isInteger(p) && p >= 0 && p <= maxPos) {
        words[p] = word;
      }
    }
  }
  return stripXmlTags(words.filter(Boolean).join(" ")).slice(0, 5000);
}

type RawOpenAlexWork = {
  doi?: unknown;
  title?: unknown;
  display_name?: unknown;
  publication_year?: unknown;
  type?: unknown;
  primary_location?: {
    landing_page_url?: unknown;
    source?: {
      display_name?: unknown;
      issn?: unknown;
      issn_l?: unknown;
    } | null;
  } | null;
  authorships?: Array<{
    raw_author_name?: unknown;
    author?: { display_name?: unknown } | null;
  }>;
  abstract_inverted_index?: unknown;
};

/** Pure parser for OpenAlex `/works/https://doi.org/{doi}` responses. */
export function parseOpenAlexWork(raw: unknown, normalizedDoi: string): DoiLookupMetadata | null {
  if (!raw || typeof raw !== "object") return null;
  const work = raw as RawOpenAlexWork;
  const title = stripXmlTags(firstString(work.title) || firstString(work.display_name)).slice(
    0,
    300,
  );
  if (!title) return null;

  const doiRaw = firstString(work.doi).replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "");
  const doi = normalizeDoi(doiRaw) ? doiRaw : normalizedDoi;
  const year =
    typeof work.publication_year === "number" &&
    Number.isInteger(work.publication_year) &&
    work.publication_year >= 1950 &&
    work.publication_year <= 2100
      ? work.publication_year
      : null;
  const venue = firstString(work.primary_location?.source?.display_name).slice(0, 200);
  const landing = firstString(work.primary_location?.landing_page_url);
  const externalUrl = /^https?:\/\//i.test(landing)
    ? landing.slice(0, 500)
    : `https://doi.org/${doi}`;
  const authors = Array.isArray(work.authorships)
    ? work.authorships
        .map((a) => firstString(a?.author?.display_name) || firstString(a?.raw_author_name))
        .filter(Boolean)
        .slice(0, 30)
        .map((n) => n.slice(0, 120))
    : [];
  const issns = extractIssns([
    ...(Array.isArray(work.primary_location?.source?.issn)
      ? work.primary_location!.source!.issn
      : []),
    work.primary_location?.source?.issn_l,
  ]);

  return {
    doi,
    doiNormalized: normalizedDoi,
    title,
    year,
    venue,
    type: mapPaperType(firstString(work.type)),
    abstract: reconstructOpenAlexAbstract(work.abstract_inverted_index),
    externalUrl,
    authors,
    issns,
  };
}

/** Prefer primary (Crossref) fields, backfilling missing abstract/venue/year/authors/ISSNs from OpenAlex. */
export function mergeDoiMetadata(
  primary: DoiLookupMetadata | null,
  secondary: DoiLookupMetadata | null,
): DoiLookupMetadata | null {
  if (!primary) return secondary;
  if (!secondary) return primary;
  const issns = [...new Set([...primary.issns, ...secondary.issns])].slice(0, 4);
  return {
    doi: primary.doi || secondary.doi,
    doiNormalized: primary.doiNormalized || secondary.doiNormalized,
    title: primary.title || secondary.title,
    year: primary.year ?? secondary.year,
    venue: primary.venue || secondary.venue,
    type: primary.type || secondary.type,
    abstract: primary.abstract || secondary.abstract,
    externalUrl: primary.externalUrl || secondary.externalUrl,
    authors: primary.authors.length > 0 ? primary.authors : secondary.authors,
    issns,
    quartile: primary.quartile ?? secondary.quartile ?? null,
    quartileSource: primary.quartileSource ?? secondary.quartileSource ?? null,
    isiQuartile: primary.isiQuartile ?? secondary.isiQuartile ?? null,
    isiQuartileSource: primary.isiQuartileSource ?? secondary.isiQuartileSource ?? null,
  };
}

const QUARTILE_RANK: Record<IsiQuartile, number> = {
  Q1: 1,
  Q2: 2,
  Q3: 3,
  Q4: 4,
};

/** Maps a 0–99 CiteScore subject percentile directly to Scopus quartiles. */
export function percentileToQuartile(percentile: number): IsiQuartile {
  if (percentile >= 75) return "Q1";
  if (percentile >= 50) return "Q2";
  if (percentile >= 25) return "Q3";
  return "Q4";
}

function parseQuartileToken(raw: unknown): IsiQuartile | null {
  if (typeof raw !== "string") return null;
  const norm = raw.trim().toUpperCase();
  if (norm === "Q1" || norm === "Q2" || norm === "Q3" || norm === "Q4") return norm;
  return null;
}

/**
 * Parses Clarivate Web of Science Journals API (`/apis/wos-journals/v1/journals`) responses.
 * Returns the highest (best) JIF quartile across all journal categories.
 */
export function parseClarivateQuartile(raw: unknown): IsiQuartileLookupResult | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const hits = Array.isArray(obj.hits) ? obj.hits : [obj];
  let best: IsiQuartile | null = null;

  const consider = (candidate: unknown) => {
    const q = parseQuartileToken(candidate);
    if (q && (!best || QUARTILE_RANK[q] < QUARTILE_RANK[best])) {
      best = q;
    }
  };

  for (const hit of hits) {
    if (!hit || typeof hit !== "object") continue;
    const h = hit as Record<string, unknown>;
    consider(h.jifQuartile);
    consider(h.quartile);
    const ranks = h.ranks as Record<string, unknown> | undefined;
    const jifList = Array.isArray(ranks?.jif) ? ranks.jif : [];
    for (const r of jifList) {
      if (r && typeof r === "object") {
        consider((r as Record<string, unknown>).quartile);
        consider((r as Record<string, unknown>).jifQuartile);
      }
    }
    const jcrYears = Array.isArray(h.journalCitationReports) ? h.journalCitationReports : [];
    for (const yr of jcrYears) {
      if (yr && typeof yr === "object") {
        consider((yr as Record<string, unknown>).quartile);
      }
    }
  }

  if (!best) return null;
  return { quartile: best, source: `Clarivate JCR (${best})` };
}

/** Best subject CiteScore percentile of a journal in one CiteScore year. */
export type CiteScoreYear = { year: number; pct: number; complete: boolean };

/**
 * Parses Elsevier Scopus Serial Title API (`/content/serial/title/issn/{ISSN}?view=CITESCORE`)
 * into the journal's best subject percentile per CiteScore year (newest first).
 * Returns null when the journal is not in Scopus; an empty list means indexed without CiteScore.
 */
export function parseElsevierCiteScoreYears(raw: unknown): CiteScoreYear[] | null {
  if (!raw || typeof raw !== "object") return null;
  const root = (raw as Record<string, unknown>)["serial-metadata-response"];
  if (!root || typeof root !== "object") return null;
  const entries = (root as Record<string, unknown>).entry;
  const list = Array.isArray(entries) ? entries : entries ? [entries] : [];
  if (list.length === 0) return null;

  const byYear = new Map<number, { pct: number; complete: boolean }>();
  let foundEntry = false;

  for (const entry of list) {
    if (!entry || typeof entry !== "object") continue;
    const e = entry as Record<string, unknown>;
    if (e.error) continue;
    foundEntry = true;

    const csList = e.citeScoreYearInfoList as Record<string, unknown> | undefined;
    const yearInfos = Array.isArray(csList?.citeScoreYearInfo)
      ? csList.citeScoreYearInfo
      : csList?.citeScoreYearInfo
        ? [csList.citeScoreYearInfo]
        : [];

    for (const yi of yearInfos) {
      if (!yi || typeof yi !== "object") continue;
      const yiRec = yi as Record<string, unknown>;
      const yearNum = Number(yiRec["@year"]);
      const year = Number.isFinite(yearNum) ? yearNum : 0;
      const complete = String(yiRec["@status"] ?? "Complete").toLowerCase() === "complete";
      const infoList = yiRec.citeScoreInformationList;
      const infos = Array.isArray(infoList) ? infoList : infoList ? [infoList] : [];
      for (const info of infos) {
        if (!info || typeof info !== "object") continue;
        const inner = (info as Record<string, unknown>).citeScoreInfo;
        const innerArr = Array.isArray(inner) ? inner : inner ? [inner] : [];
        for (const item of innerArr) {
          if (!item || typeof item !== "object") continue;
          const ranks = (item as Record<string, unknown>).citeScoreSubjectRank;
          const rankArr = Array.isArray(ranks) ? ranks : ranks ? [ranks] : [];
          for (const r of rankArr) {
            if (!r || typeof r !== "object") continue;
            const pct = Number((r as Record<string, unknown>).percentile);
            if (!Number.isFinite(pct) || pct < 0 || pct > 100) continue;
            const prev = byYear.get(year);
            if (!prev || pct > prev.pct) byYear.set(year, { pct, complete });
          }
        }
      }
    }
  }

  if (!foundEntry) return null;
  return [...byYear.entries()].map(([year, v]) => ({ year, ...v })).sort((a, b) => b.year - a.year);
}

/**
 * Scopus quartile for a paper: the journal's CiteScore ranking in the paper's publication year,
 * as academic reporting expects. When that year has no complete ranking (the current year, or a
 * year outside the journal's coverage) the nearest complete year is used; without a publication
 * year, the latest complete year. Percentile 75–99 = Q1, 50–74 = Q2, 25–49 = Q3, 0–24 = Q4.
 */
export function pickScopusQuartile(
  years: readonly CiteScoreYear[],
  pubYear?: number | null,
): QuartileLookupResult {
  const complete = years.filter((y) => y.complete);
  const pool = complete.length > 0 ? complete : years;
  if (pool.length === 0) return { quartile: "scopus", source: "Scopus indexed" };

  let chosen = pool[0]!; // newest
  if (pubYear) {
    for (const y of pool) {
      const d = Math.abs(y.year - pubYear);
      const best = Math.abs(chosen.year - pubYear);
      // Closest year wins; on a tie prefer the earlier one (the ranking known at publication).
      if (d < best || (d === best && y.year < chosen.year)) chosen = y;
    }
  }
  const q = percentileToQuartile(chosen.pct);
  const yearLabel = chosen.year > 0 ? ` ${chosen.year}` : "";
  return {
    quartile: q,
    source: `Scopus CiteScore${yearLabel} (percentile ${Math.round(chosen.pct)} → ${q})`,
  };
}

/** Convenience: parse a Serial Title response and pick the quartile for `pubYear`. */
export function parseElsevierScopusQuartile(
  raw: unknown,
  pubYear?: number | null,
): QuartileLookupResult | null {
  const years = parseElsevierCiteScoreYears(raw);
  return years ? pickScopusQuartile(years, pubYear) : null;
}

const ACADEMIC_TITLES = new Set(["dr", "prof", "professor", "engr", "mr", "ms", "mrs", "miss"]);
const COMMON_NAME_PREFIXES = new Set([
  "md",
  "mohd",
  "mohammad",
  "mohammed",
  "muhammad",
  "muhammed",
  "mst",
  "most",
]);

function alphaTokens(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function stripTitles(tokens: string[]): string[] {
  let i = 0;
  while (i < tokens.length && ACADEMIC_TITLES.has(tokens[i]!)) i++;
  return tokens.slice(i);
}

function distinguishingTokens(name: string): string[] {
  const noTitles = stripTitles(alphaTokens(name)).filter((t) => t.length >= 2);
  const stripped = noTitles.filter((t) => !COMMON_NAME_PREFIXES.has(t));
  return stripped.length > 0 ? stripped : noTitles;
}

function isOrderedSubsequence(shorter: string[], longer: string[]): boolean {
  let i = 0;
  for (let j = 0; j < longer.length && i < shorter.length; j++) {
    if (shorter[i] === longer[j]) i++;
  }
  return i === shorter.length;
}

/**
 * Matches an abbreviated academic author name (e.g. "M. H. Mia", "M. Z. Hasan", "M. Tarekuzzaman")
 * against a full MRSL profile name (e.g. "Md. Hasan Mia", "Dr. Md. Zahid Hasan", "Md. Tarekuzzaman").
 */
function matchesAbbreviatedAuthorName(authorName: string, profileName: string): boolean {
  const aRaw = stripTitles(alphaTokens(authorName));
  const bRaw = stripTitles(alphaTokens(profileName));
  if (aRaw.length < 2 || bRaw.length < 2) return false;

  const aLast = aRaw[aRaw.length - 1]!;
  const bLast = bRaw[bRaw.length - 1]!;
  if (aLast.length < 3 || aLast !== bLast) return false;

  const aLead = aRaw.slice(0, -1);
  const bLead = bRaw.slice(0, -1);
  // Only treat as abbreviated if at least one leading token is a 1-letter initial.
  if (!aLead.some((t) => t.length === 1)) return false;

  // Guard against overly broad single-initial + common surname matches (e.g. "M. Rahman" / "A. Islam").
  if (aLead.length === 1 && aLast.length < 8 && bLead.length > 1) return false;

  // Every leading token in the abbreviated author name must match bLead in order,
  // and if bLead has more tokens, all of bLead's distinguishing initials must be covered
  // (so "M. Hasan" does not match "Md. Zahid Hasan", while "M. Z. Hasan" does).
  if (aLead.length !== bLead.length) return false;

  for (let i = 0; i < aLead.length; i++) {
    const at = aLead[i]!;
    const bt = bLead[i]!;
    if (at.length === 1) {
      if (bt[0] !== at) return false;
    } else if (at !== bt) {
      // Allow "md" <-> "mohammad" prefix equivalence in the leading slot
      if (!(COMMON_NAME_PREFIXES.has(at) && COMMON_NAME_PREFIXES.has(bt))) return false;
    }
  }
  return true;
}

/**
 * Matches an author name against a member's profile full name while avoiding false collisions
 * across shared titles or common prefixes like "Md." / "Mohammad" (e.g., "Md. Atikur Rahman"
 * will NOT match "Md. Sajjadur Rahman", while "Md. Zahid Hasan" matches "Dr. Md. Zahid Hasan").
 */
export function matchesAuthorName(
  authorName: string,
  profileName: string,
  opts?: { allowInitials?: boolean },
): boolean {
  const aClean = authorName.trim().toLowerCase();
  const bClean = profileName.trim().toLowerCase();
  if (!aClean || !bClean) return false;
  if (aClean === bClean) return true;

  const coreA = distinguishingTokens(authorName);
  const coreB = distinguishingTokens(profileName);
  if (coreA.length > 0 && coreB.length > 0) {
    // Exact distinguishing-name match (e.g. "Md. Tarekuzzaman" <-> "Md Tarekuzzaman",
    // "Mohammad Hasin Ishraq" <-> "Md. Hasin Ishraq", "Sajjadur Rahman" <-> "Md. Sajjadur Rahman").
    if (coreA.length === coreB.length && coreA.every((t, i) => t === coreB[i])) {
      if (coreA.length >= 2 || coreA[0]!.length >= 5) return true;
    }
    // Contiguous/ordered multi-token subset (e.g. "Md. Zillur Rahman" <-> "Md Zillur Rahman Naim").
    const [shorter, longer] = coreA.length <= coreB.length ? [coreA, coreB] : [coreB, coreA];
    if (
      shorter.length >= 2 &&
      shorter.length < longer.length &&
      isOrderedSubsequence(shorter, longer)
    ) {
      return true;
    }
  }

  if (opts?.allowInitials) {
    return matchesAbbreviatedAuthorName(authorName, profileName);
  }
  return false;
}
