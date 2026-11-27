/**
 * Lower-case, strip diacritics, drop punctuation, collapse whitespace.
 * "Md. Rafiul-Islam  " -> "md rafiul islam"
 */
export function normalize(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function words(input: string): string[] {
  const n = normalize(input);
  return n ? n.split(" ") : [];
}

/** Keep only what is useful for an ID-style match: letters and digits. */
export function normalizeId(input: string): string {
  return input
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

export const STOPWORDS = new Set([
  "a",
  "an",
  "and",
  "as",
  "at",
  "by",
  "for",
  "from",
  "in",
  "into",
  "is",
  "of",
  "on",
  "or",
  "the",
  "to",
  "using",
  "via",
  "with",
  "based",
  "towards",
  "toward",
]);
