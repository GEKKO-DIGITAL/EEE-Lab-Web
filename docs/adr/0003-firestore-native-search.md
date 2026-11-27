# ADR 0003 — Search with Firestore-native token documents (no search SaaS)

**Status:** accepted

## Context

Users search by first name, last name, full name, student ID, paper title or keyword — not by document id. Firestore has no full-text search. Algolia/Typesense would add a vendor, a sync pipeline and recurring cost for a dataset of a few thousand documents.

## Decision

- `packages/search` defines a pure projection `*ToSearchDoc(entity, now)` producing `searchDocs/{type}_{id}` with:
  - `tokens[]`: normalised (lower-case, diacritics stripped) prefixes of each name part, the full name, exact and prefix student ID, and title/keyword tokens, capped to keep documents small;
  - `type`, `title`, `subtitle`, `href` (slug-based), `visibility`, `updatedAt`.
- The search route runs one `array-contains` on the normalised token (plus an `in` on allowed types), ordered by a precomputed per-type `rank` field, with cursor pagination — a single composite index per type.
- The web app writes the projection inline on every create/update/delete; Cloud Functions re-project on write and nightly (`repairSearchIndexDaily`) as a safety net.
- Only public/visible entities are projected, so the public search can never leak a draft or a private person.

## Consequences

- Zero extra infrastructure; search is as consistent as the write path.
- No fuzzy/typo tolerance beyond prefixes; acceptable for the stated use cases (names and IDs).
- Document ids never appear in results; everything links through slugs.
- If the dataset grows by orders of magnitude the projection can be shipped to a search service without changing callers, since `@eee/search` is the only producer.
