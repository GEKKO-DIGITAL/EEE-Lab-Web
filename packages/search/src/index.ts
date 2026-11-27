export { normalize, normalizeId, words, STOPWORDS } from "./normalize";
export {
  buildPersonTokens,
  buildTextTokens,
  queryTokens,
  LIMITS,
  type PersonTokenInput,
} from "./tokenize";
export * from "./docs";

/** Visibility tiers for the unified `searchDocs` index. */
export const SEARCH_VISIBILITY = ["public", "members", "staff"] as const;
export type SearchVisibility = (typeof SEARCH_VISIBILITY)[number];

export const SEARCH_DOC_TYPES = [
  "person",
  "paper",
  "event",
  "news",
  "project",
  "research",
  "opportunity",
  "achievement",
] as const;
export type SearchDocType = (typeof SEARCH_DOC_TYPES)[number];

export function searchDocId(type: SearchDocType, id: string) {
  return `${type}_${id}`;
}
