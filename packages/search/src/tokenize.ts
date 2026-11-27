import { normalize, normalizeId, STOPWORDS, words } from "./normalize";

/** Hard ceilings keep documents small and index writes cheap. */
export const LIMITS = {
  maxPrefixLen: 20,
  maxTokensPerDoc: 400,
  minIdPrefix: 3,
  minWordPrefix: 1,
  minPhrasePrefix: 2,
} as const;

function prefixes(value: string, min: number, max: number = LIMITS.maxPrefixLen): string[] {
  const out: string[] = [];
  const upper = Math.min(value.length, max);
  for (let i = min; i <= upper; i++) out.push(value.slice(0, i));
  return out;
}

function cap(tokens: Iterable<string>): string[] {
  const unique = Array.from(new Set(tokens)).filter(Boolean);
  return unique.slice(0, LIMITS.maxTokensPerDoc);
}

export type PersonTokenInput = {
  firstName: string;
  lastName: string;
  /** Optional nickname / display name variants. */
  aliases?: string[];
  studentId?: string | null;
  /** Searchable by staff only; still tokenised so admin search works. */
  email?: string | null;
};

/**
 * Tokens for a person document. Supports typing:
 *  - a first or last name (any part), by prefix
 *  - "first last" or "last first" as a phrase, by prefix
 *  - a student ID, by prefix (>= 3 chars)
 */
export function buildPersonTokens(input: PersonTokenInput): string[] {
  const tokens = new Set<string>();
  const first = normalize(input.firstName);
  const last = normalize(input.lastName);
  const parts = [...words(first), ...words(last)];

  for (const part of parts) {
    for (const p of prefixes(part, LIMITS.minWordPrefix)) tokens.add(p);
  }

  const phrases = new Set<string>();
  if (first && last) {
    phrases.add(`${first} ${last}`);
    phrases.add(`${last} ${first}`);
  }
  // Also support "middle last" style typing when first name has 2+ words.
  if (parts.length > 2) {
    phrases.add(parts.slice(1).join(" "));
  }
  for (const alias of input.aliases ?? []) {
    const a = normalize(alias);
    if (a) phrases.add(a);
  }
  for (const phrase of phrases) {
    for (const p of prefixes(phrase, LIMITS.minPhrasePrefix, 40)) tokens.add(p);
  }

  if (input.studentId) {
    const id = normalizeId(input.studentId);
    for (const p of prefixes(id, LIMITS.minIdPrefix, 24)) tokens.add(p);
  }
  if (input.email) {
    const local = normalizeId(input.email.split("@")[0] ?? "");
    for (const p of prefixes(local, LIMITS.minIdPrefix, 24)) tokens.add(p);
  }

  return cap(tokens);
}

/**
 * Tokens for a title-like field (papers, events, news, projects).
 *  - whole-title prefix (so typing the start of a title matches)
 *  - per-word prefixes for significant words (>= 3 chars, no stopwords)
 */
export function buildTextTokens(title: string, extra: string[] = []): string[] {
  const tokens = new Set<string>();
  const full = normalize(title);
  for (const p of prefixes(full, LIMITS.minPhrasePrefix, 40)) tokens.add(p);

  const ws = [...words(full), ...extra.flatMap((e) => words(e))];
  for (const w of ws) {
    if (w.length < 3 || STOPWORDS.has(w)) continue;
    for (const p of prefixes(w, 2)) tokens.add(p);
  }
  return cap(tokens);
}

/**
 * Turn a user query into the token we look up with `array-contains`.
 * Firestore cannot AND two array-contains, so we match the full phrase first;
 * callers may fall back to `fallbackToken` (the longest word) if nothing hits.
 */
export function queryTokens(q: string): { primary: string; fallback: string | null } {
  const n = normalize(q).slice(0, 40);
  const ws = n.split(" ").filter(Boolean);
  const longest = ws.reduce((a, b) => (b.length > a.length ? b : a), "");
  const idLike = normalizeId(q);
  const primary = /^\d/.test(idLike) && idLike.length >= LIMITS.minIdPrefix ? idLike : n;
  return { primary, fallback: ws.length > 1 && longest !== n ? longest : null };
}
