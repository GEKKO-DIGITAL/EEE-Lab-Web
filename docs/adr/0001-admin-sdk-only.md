# ADR 0001 — All data access goes through the Admin SDK; rules are deny-all

**Status:** accepted

## Context

Firebase's default model lets browsers talk to Firestore directly, guarded by Security Rules. For this platform the rules would have to encode a seven-role RBAC matrix, per-field visibility (private contact info, pending accounts), denormalised writes (search tokens, counters, fan-out) and audit logging. Rules cannot write audit entries or maintain derived documents, and every bug in them is an immediate data leak.

## Decision

- The browser never receives a Firestore client or a Supabase SDK. The only Firebase client SDK in the bundle is Auth (sign-in / ID token).
- Every structured read and write happens in Next.js server code (RSC, Server Actions, route handlers) through `firebase-admin`, behind `require*` guards from `@eee/rbac`. Binary objects use Supabase Storage via the server (ADR 0009).
- `firestore.rules` and `storage.rules` are `allow read, write: if false`. CI fails if a permissive rule appears.
- Data access is behind a small `Db` / `Collection` interface (`apps/web/src/lib/db`) with `FirestoreDb` and `MemoryDb` implementations, so repos don't import firebase-admin directly.

## Consequences

- One place to enforce permissions, shape DTOs (strip uids, tokens, private fields) and write audit entries.
- Real-time listeners are not available; lists use cursor pagination and TanStack Query refetch instead, which is adequate for a departmental site.
- Firestore reads are billed to the server; RSC caching with `revalidateTag` keeps public traffic cheap.
- Cloud Functions reconcile derived data (search docs, counters) as a safety net since rules can't.
