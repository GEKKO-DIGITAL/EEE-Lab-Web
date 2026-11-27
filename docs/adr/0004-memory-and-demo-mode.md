# ADR 0004 — `DATA_SOURCE=memory` and `AUTH_MODE=demo` for development and e2e

**Status:** accepted

## Context

Running the Firebase emulators needs Java and a Firebase project; CI and contributors should be able to run the full product (every role, every admin page) without either. Playwright tests must be deterministic.

## Decision

- `Db` has two implementations: `FirestoreDb` and `MemoryDb`. `MemoryDb` loads the faker dataset from `src/lib/fixtures/generate.ts` (seeded, deterministic) and supports the same filters, ordering and cursors.
- `AUTH_MODE=demo` enables `POST /api/auth/demo { role }`, which issues the normal session cookie for fixture users `demo-<role>` / `pending-N`. It is hard-disabled when `NODE_ENV=production` (returns 404), independent of env.
- The same fixtures seed Firestore (`pnpm seed`), so demo and emulator data are identical.
- Both flags are read only on the server (`env.ts` guards against client evaluation).

## Consequences

- `pnpm dev` works out of the box; Playwright boots the app in demo mode.
- Memory writes are process-local and vanish on restart — acceptable for development.
- Any divergence between `MemoryDb` and `FirestoreDb` is a bug; shared `db.test.ts` covers cursor and filter semantics.
