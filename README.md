# Department of EEE — web platform

Public website + member portal + admin CMS for a Department of Electrical & Electronic Engineering. One Next.js app serves the public site (people, papers, events, news, research, projects, achievements, gallery, contact), role-based member portals (student / alumni / teacher) and a full admin area (content editors, review queues, registrations, inbox, accounts, settings, activity log, export). Firestore is the only database and is accessed **exclusively from the server via the Admin SDK**.

- Light and dark themes, responsive from 360px to ultra-wide (content runs edge to edge up to 1800px), skeleton loading on every list and detail page, cursor pagination everywhere, restrained scroll and hover animation (reduced-motion aware).
- Search is designed around how people actually look things up: first name, last name, full name or student ID. Firebase document ids, uids and tokens are never shown in the UI.
- Errors shown to users are always friendly copy; developer details stay in server logs.
- English only today, but all copy goes through `packages/config` and routes are locale-agnostic, so adding a locale is additive.

---

## Contents

1. [Tech stack](#tech-stack)
2. [Repository layout](#repository-layout)
3. [Getting started](#getting-started)
4. [Runtime modes](#runtime-modes)
5. [Environment variables](#environment-variables)
6. [Scripts](#scripts)
7. [Roles and permissions](#roles-and-permissions)
8. [Sign-up and invites](#sign-up-and-invites)
9. [Data model and search](#data-model-and-search)
10. [Cloud Functions](#cloud-functions)
11. [Security](#security)
12. [Testing and quality gates](#testing-and-quality-gates)
13. [Deployment](#deployment)
14. [Known tradeoffs](#known-tradeoffs)
15. [Architecture decisions](#architecture-decisions)

---

## Tech stack

Only what the product needs, taken from the GEKKO DIGITAL tech stack guide:

| Area           | Choice                                                                                                                                                                                                                           |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Framework      | Next.js 15.5 (App Router, RSC, Server Actions, custom Node HTTP server `apps/web/server.ts`), React 19, TypeScript strict                                                                                                        |
| Realtime       | Socket.IO (`socket.io` / `socket.io-client`) over same-origin `/api/realtime` WebSockets for Student, Teacher, and Alumni notifications                                                                                          |
| Monorepo       | pnpm workspaces + Turborepo                                                                                                                                                                                                      |
| Styling / UI   | Tailwind CSS v4, shadcn/ui (Radix primitives), Lucide icons, `next-themes`, `sonner` toasts, `cmdk`                                                                                                                              |
| Animation      | `motion` (Framer Motion, `LazyMotion` + `m.*`) with an Astryx / Aceternity-style layer in `components/astryx`                                                                                                                    |
| Type           | Space Grotesk (headings), Geist (body), JetBrains Mono (IDs, numbers, `// labels`), via Fontsource / `geist`                                                                                                                     |
| Data on client | TanStack Query (cursor pages), TanStack Table (tables), `nuqs` (URL-synced filters, `?size=`, `?view=`)                                                                                                                          |
| Forms          | React Hook Form + Zod (schemas shared with the server through `@eee/schemas`)                                                                                                                                                    |
| Backend        | Firebase Firestore + Auth via **firebase-admin** / client Auth SDK; **Supabase Storage** (server service-role only) for images and registration proofs; `sharp` WebP compression (covers ≤ 2 MB, profile ≤ 1 MB, gallery ≤ 4 MB) |
| Sessions       | HttpOnly JWT cookie signed with `jose` (HS256), custom claims mirrored into the token                                                                                                                                            |
| Functions      | Cloud Functions for Firebase (2nd gen, Node 22, `asia-south1`), bundled with esbuild                                                                                                                                             |
| Env            | `@t3-oss/env-nextjs` + Zod                                                                                                                                                                                                       |
| Abuse control  | Upstash Ratelimit (sliding window; in-memory fallback when unset), Firebase App Check (reCAPTCHA v3)                                                                                                                             |
| Testing        | Vitest + Testing Library (unit), Playwright (e2e, desktop + mobile), Firebase Emulators                                                                                                                                          |
| Quality        | ESLint (flat config), Prettier, Husky + lint-staged, Commitlint (conventional commits)                                                                                                                                           |
| CI / hosting   | GitHub Actions (format, lint, typecheck, unit, build, e2e, rules check), Cloud Run / Node VPS for the web app (supports 15 MB multipart upload intake)                                                                           |

Deliberately **not** used: client-side Firestore SDK, Supabase Auth/Postgres/Realtime or a browser Supabase SDK, a global state library (Zustand is in the guide but nothing needs shared client state yet), a charting library, a headless CMS or a search SaaS.

## Repository layout

```
apps/
  web/                    Next.js app (public site, portals, admin, API routes)
    src/app/              Route groups: (public), (auth), portal/, api/
    src/features/<name>/  One folder per domain: schema-backed repo, server actions, components, params
    src/lib/              db (Db abstraction: memory | firestore), auth, errors, security, firebase, fixtures
    src/components/       ui (shadcn), astryx (animated layer), eee (EEE motifs), cards, layout, shared (skeletons, pagination)
    scripts/              seed.ts, bootstrap-masteradmin.ts
    e2e/                  Playwright smoke suite
  functions/              Cloud Functions (Firestore triggers, auth trigger, scheduled jobs)
packages/
  schemas/                Zod entities + DTOs shared by web, functions and scripts
  rbac/                   Roles, levels, permissions, route policy (pure, tested)
  search/                 Tokenizer + searchDoc projection (pure, tested)
  config/                 Site config, navigation, copy
scripts/                  Repo tooling: scaffold-feature.mjs, lint-staged-eslint.mjs
firebase/                 firebase.json, deny-all rules, indexes, emulator config
docs/adr/                 Architecture decision records
.cursor/rules/            Contributor rules for humans and AI agents (data access, security, UI, motion, conventions, tests)
samples/                  Design inspiration only; nothing is imported from here
```

Every feature folder follows the same shape: `schema` (from `@eee/schemas`) → `*.repo.ts` (server-only data access) → `actions.ts` (Server Actions wrapped in `safeAction`) → `components/` → optional `params.ts` (`nuqs` parsers).

## Getting started

Prerequisites: Node 22 (`.nvmrc`), pnpm 9+. Java 21+ only if you want to run the Firebase emulators.

```bash
pnpm install
cp apps/web/.env.example apps/web/.env.local   # defaults are the demo mode below
pnpm dev                                       # http://localhost:3000
```

With the defaults you get a fully working site backed by a deterministic in-memory dataset, and a role picker on `/sign-in` that lets you enter the portal as any role. No Firebase project required.

## Runtime modes

Two environment flags control how the app runs; everything else is identical.

| Flag          | Values                 | What it does                                                                                                                                                                        |
| ------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATA_SOURCE` | `memory` / `firestore` | `memory` serves the faker fixtures from `src/lib/fixtures` through the same `Db` interface; writes persist for the lifetime of the server process. `firestore` uses firebase-admin. |
| `AUTH_MODE`   | `demo` / `firebase`    | `demo` enables `POST /api/auth/demo` and the role picker (uids `demo-<role>`, `pending-N`). **Disabled automatically when `NODE_ENV=production`.** `firebase` uses Firebase Auth.   |

Typical combinations:

- Local UI work: `memory` + `demo` (default).
- Local against emulators: `firestore` + `firebase` with `FIRESTORE_EMULATOR_HOST` / `FIREBASE_AUTH_EMULATOR_HOST` set and `NEXT_PUBLIC_USE_AUTH_EMULATOR=true`; run `pnpm emulators` and `pnpm seed --yes`.
- Production: `firestore` + `firebase`.

## Environment variables

All variables are validated at boot by `apps/web/src/env.ts` (t3-env). The full list with comments is in `apps/web/.env.example`. The important ones:

| Variable                                              | Notes                                                                                                                             |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `SESSION_SECRET`                                      | ≥ 48 random bytes, base64. Rotating it signs everyone out.                                                                        |
| `SESSION_COOKIE_NAME`, `SESSION_MAX_AGE_DAYS`         | Cookie name and lifetime (default 5 days; the token is refreshed server-side on activity).                                        |
| `NEXT_PUBLIC_SITE_URL`                                | Canonical origin for metadata, sitemap and absolute links.                                                                        |
| `NEXT_PUBLIC_FIREBASE_*`                              | Web config for Firebase Auth only (no Firestore client is ever created).                                                          |
| `FIREBASE_SERVICE_ACCOUNT_BASE64` or ADC              | Admin SDK credentials. `FIREBASE_PROJECT_ID` if not derivable.                                                                    |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`           | Required when `DATA_SOURCE=firestore`. Server-only Storage access (covers, gallery, proofs). Never `NEXT_PUBLIC_`.                |
| `SUPABASE_MEDIA_BUCKET`, `SUPABASE_PROOFS_BUCKET`     | Defaults `media` (public) and `proofs` (private).                                                                                 |
| `MASTERADMIN_EMAIL`                                   | Used by `pnpm bootstrap:masteradmin` to grant the first master admin.                                                             |
| `UPSTASH_REDIS_REST_URL/TOKEN`                        | Optional. Without them rate limiting falls back to a per-instance in-memory window.                                               |
| `NEXT_PUBLIC_RECAPTCHA_SITE_KEY`, `APP_CHECK_ENFORCE` | App Check. Tokens are attached when the key exists; the server rejects missing/invalid tokens only when `APP_CHECK_ENFORCE=true`. |

Secrets never reach the client: only `NEXT_PUBLIC_*` keys are bundled, and `src/env.ts` guards server-only reads so client imports can't throw.

## Scripts

Root (`pnpm <script>`):

| Script                                            | Description                                                                           |
| ------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `dev`                                             | Custom Node + Next dev server with Socket.IO on :3000 (`dev:next` for Turbopack only) |
| `build` / `lint` / `typecheck` / `test`           | Turborepo across all workspaces                                                       |
| `test:e2e`                                        | Playwright smoke suite (starts its own server in demo mode)                           |
| `format` / `format:check`                         | Prettier                                                                              |
| `seed -- --dry-run` / `seed -- --yes [--seed 42]` | Faker dataset → Firestore (emulator if `FIRESTORE_EMULATOR_HOST` is set)              |
| `bootstrap:masteradmin`                           | Creates/links the Auth user from `MASTERADMIN_EMAIL` and sets the `masteradmin` claim |
| `emulators`                                       | Auth + Firestore + Storage + Functions emulators with import/export                   |
| `firebase:deploy:rules`                           | Deploys Firestore rules, indexes and Storage rules                                    |
| `firebase:deploy:functions`                       | Builds and deploys `apps/functions`                                                   |
| `scaffold:feature <plural-name>`                  | Generates a full new feature slice and registers it everywhere (see Adding a feature) |

## Roles and permissions

Roles form a privilege ladder (`packages/rbac/src/roles.ts`): `pending (0) < student = alumni (10) < teacher (20) < admin (30) < superadmin (40) < masteradmin (50)`. **Product roles in this release:** `student`, `alumni`, `admin` (plus `pending` during signup). `teacher`, `superadmin` and `masteradmin` remain in the type system for existing data and bootstrap, but are commented out of `ENABLED_ROLES` and their dedicated UI routes (Teaching, invites, settings, research-areas, system/export). Permissions are named `<resource>:<verb>` and map to a minimum role (`permissions.ts`). The same `can(role, permission)` runs in middleware (route policy), server guards and the UI. Summary:

| Capability                                                                                                          | student | alumni | admin |
| ------------------------------------------------------------------------------------------------------------------- | :-----: | :----: | :---: |
| Edit own profile, view member directory                                                                             |    ✓    |   ✓    |   ✓   |
| Register for events, read student/member news                                                                       |    ✓    |   –    |   ✓   |
| Submit project / thesis                                                                                             |    ✓    |   –    |   ✓   |
| Read alumni news, post opportunities                                                                                |    –    |   ✓    |   ✓   |
| Edit any content, publish news/papers, inbox, approve registrations, assign roles, suspend accounts, view audit log |    –    |   –    |   ✓   |

An actor may only act on accounts they strictly outrank.

## Sign-up and invites

Hybrid model (`docs/adr/0005-hybrid-signup.md`):

- **Students and alumni** self-register (email/password or Google) with Student ID and Batch (the backend automatically derives Expected Graduation / Graduation Year from Batch and IIUC Student IDs like `C221022` / `c241322`) → account is `pending` → an admin approves from **Admin → Registrations**, optionally linking the account to an existing person record (matched by student ID / email) or creating one with `graduationYear` saved. During their graduation year, students see a grace-window banner on `/portal` to request an early Alumni upgrade (non-image academic proof) or a year-gap extension (reviewed at **Admin → Graduation requests**); otherwise the nightly scheduled job transitions them to Alumni automatically.
- **Admins** are created by an existing admin (Accounts) or via `pnpm bootstrap:masteradmin` (elevated bootstrap account; the masteradmin persona itself is not a product role in this release).
- Staff invites / teacher onboarding stay in the codebase but are switched off with those roles.

Sessions: the client signs in with Firebase Auth, posts the ID token to `/api/auth/session`, the server verifies it, loads the `users/{uid}` document and issues an HttpOnly JWT (role, status, `sessionVersion`). Role changes, suspensions and "sign out everywhere" bump `sessionVersion`, which invalidates all existing cookies on the next request.

## Data model and search

Collections (`COLLECTIONS` in `@eee/schemas`): `people`, `graduationRequests`, `supervisorRequests`, `users`, `papers`, `events` (+ `registrations` subcollection), `news`, `researchAreas`, `projects`, `achievements`, `galleryAlbums`, `opportunities`, `messages` (contact inbox), `invites`, `auditLogs`, `searchDocs`, `settings`, `stats`, `userNotifications`, `broadcastNotifications`, `notificationState`.

- `people` is the public identity (students, alumni, teachers, staff) and is decoupled from `users` (login accounts). A person may exist without an account; an account links to at most one person via `userUid`.
- Every entity stores both `createdAt`/`updatedAt` ISO strings and a stable **human slug** (`people/<slug>`, `events/<slug>`); the UI and URLs never expose Firestore document ids or uids. Admin tables show student IDs, emails and names instead.
- **Search without a search service**: `@eee/search` projects each public entity into a `searchDocs/{type_id}` document with `tokens[]` built from first/last/full name prefixes, student ID (exact and prefix), and title/keyword tokens. Queries are a single `array-contains` on the normalised token, ordered by a per-type `rank`, with cursor pagination; the command palette (Ctrl+K) and `/search` use the same route. Per-list filters (type, year, status, …) live in the URL via `nuqs`.
- **Cursor pagination**: every list API returns `{ ok: true, data: { items, nextCursor } }` where the cursor is an opaque base64 of the ordering fields. The client turns cursors into numbered pages (`usePager`: cursor stack, next page prefetched). Page size is 10 by default with 10 / 20 / 30 / 50 choices (`?size=`); there are no totals, so the bar shows the visible range and page number. Lists open as a table and offer a grid view (`?view=grid`).
- **Caching**: public pages are RSC-cached and tagged (`people`, `papers`, …); admin and member actions call `revalidateTag` after writes.
- Indexes are derived from the queries in `features/*/*.repo.ts` and live in `firebase/firestore.indexes.json`.

## Cloud Functions

`apps/functions` (Node 22, region `asia-south1`, 256 MiB, 120 s):

| Function                                                                                                                                         | Trigger           | Purpose                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `onPersonWritten`                                                                                                                                | Firestore         | Sync `searchDocs`, move `stats` buckets on type/visibility change, fan out name/slug changes to papers, events, projects, achievements, research areas |
| `onPaperWritten`, `onEventWritten`, `onProjectWritten`, `onResearchAreaWritten`, `onNewsWritten`, `onOpportunityWritten`, `onAchievementWritten` | Firestore         | Idempotent `searchDocs` sync; published/active counters where applicable                                                                               |
| `onAuthUserDeleted`                                                                                                                              | Auth              | Unlinks the person record, deletes `users/{uid}`, writes an `account.purge` audit entry                                                                |
| `recomputeStatsHourly`                                                                                                                           | Schedule (hourly) | Recomputes aggregate counts and self-heals drift (audited)                                                                                             |
| `cleanupInvitesDaily`                                                                                                                            | Schedule (daily)  | Deletes invites expired more than 30 days ago                                                                                                          |
| `purgeAuditLogsDaily`                                                                                                                            | Schedule (daily)  | Deletes audit entries past their 365-day `expiresAt`                                                                                                   |
| `purgeNotificationsDaily`                                                                                                                        | Schedule (daily)  | Deletes expired direct and broadcast notifications past their 90-day `expiresAt`                                                                       |
| `repairSearchIndexDaily`                                                                                                                         | Schedule (daily)  | Re-projects everything updated in the last 25 h, catching any missed trigger                                                                           |
| `cleanupOrphanMediaDaily`                                                                                                                        | Schedule (daily)  | Deletes uncommitted `media/` uploads older than 24 h (audited)                                                                                         |
| `transitionGraduatedStudentsDaily`                                                                                                               | Schedule (daily)  | Transitions students whose `graduationYear < currentDhakaYear` to Alumni, syncs linked student roles/claims, respects active year-gap extensions       |

The web app performs the same search projection and counter updates inline on write, so the site is correct even before functions are deployed; the functions make it eventually consistent under concurrent edits, external writes and failures.

## Security

- **Admin SDK + server Storage only.** `firebase/firestore.rules` (and unused `storage.rules`) are deny-all; CI fails if a permissive rule is introduced. Browsers never receive a Firestore client or Supabase SDK. Images and proofs use Supabase Storage via the server service-role key (ADR 0009).
- **Middleware + guards.** `middleware.ts` applies the route policy from `@eee/rbac` (public / sign-in / pending / forbidden) and returns JSON envelopes (401/403) for `/api/*`. Server Actions and route handlers additionally call `requireUser / requireMember / requireRole / requirePermission`.
- **Error envelope.** `AppError(code)` + `safeAction` produce `{ ok: false, error: { code, title, description } }` with user-facing copy from `lib/errors/messages.ts`. Stack traces and internal messages never leave the server; global and segment error boundaries render friendly pages.
- **Headers.** Strict CSP with a per-request nonce (passed down to the theme script), HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`; `x-powered-by` removed.
- **Rate limiting.** Buckets `auth`, `signup`, `contact`, `search`, `upload`, `media`, `graduation` (`lib/security/rate-limit.ts`), Upstash sliding window or in-memory fallback, 429 with a friendly message.
- **Media uploads.** Cover images (`event-cover`, `news-cover`, `project-cover`, `research-cover`), gallery photos (`gallery-photo`), profile photos (`person-photo`), and registration proofs upload originals (up to 15 MB) to `/api/uploads/image` or `/api/registration/proof`. The server strips EXIF/GPS and compresses every image with `sharp` to WebP: covers/proofs ≤ 2 MB, profile photos ≤ 1 MB, gallery photos ≤ 4 MB. Gallery capacity is 3 albums × 15 photos. Replacing a profile photo or deleting an album removes the previous Supabase objects. Firestore keeps path fields only. Uncommitted media objects are purged after 24 h by `cleanupOrphanMediaDaily`.
- **App Check.** reCAPTCHA v3 token sent as `x-firebase-appcheck` on session exchange and contact form; verified server-side when `APP_CHECK_ENFORCE=true`.
- **Audit log.** Every admin mutation records actor (by display name), action, target label and a diff; viewable at Admin → Activity, retained 365 days.
- **Registration proof.** While waiting for approval an applicant can attach a photo (up to 15 MB original, compressed server-side to ≤ 2 MB WebP) or PDF (≤ 2 MB) of their student ID (`POST /api/registration/proof`, checked by file signature, rate limited under the `upload` bucket). Reviewers with `registrations:review` open **Review** on a request to see every detail plus the proof (`GET /api/admin/registrations/proof`, private, never cached). The file is stored under `registration-proofs/` in the private Supabase `proofs` bucket (in memory in demo mode) and deleted as soon as the request is approved or declined.
- **No identifiers in the UI.** Viewer chips, account tables, exports and invite screens are built from DTOs (`ViewerChip`, `AccountRow`) that omit uids, `sessionVersion`, providers and tokens. The e2e suite asserts this.

## Testing and quality gates

```bash
pnpm format:check && pnpm lint && pnpm typecheck && pnpm test   # what CI runs
pnpm test:e2e                                                  # Playwright, desktop + mobile
```

- Unit (Vitest): rbac matrix, search tokenizer, Db cursor helpers, guards, rate limiter, functions stats/export list.
- E2E (Playwright, demo mode): public pages, theme toggle, search, sign-in per role, member flows, admin approve/invite/settings/export, API 401/403 envelopes, "no uid/token in visible text".
- Emulators: `pnpm emulators` then `pnpm seed --yes` to exercise the Firestore path locally; `firebase/README.md` has details.
- Lighthouse (production build, desktop): performance 99, accessibility 100, best practices 100, SEO 92 — see tradeoffs below for the remaining SEO point.

Pre-commit runs lint-staged (ESLint + Prettier) and Commitlint enforces conventional commits.

## Deployment

1. **Firebase**: create a project, enable Auth (Email/Password + Google), Firestore, App Check (Storage optional/unused). Copy `firebase/.firebaserc.example` → `.firebaserc`. `pnpm firebase:deploy:rules`, then `pnpm firebase:deploy:functions`.
2. **Supabase Storage**: create a project; add public bucket `media` (public SELECT only) and private bucket `proofs` (no public policies). Copy Project URL + `service_role` key into `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` on the web app and on Cloud Functions. Optionally ping the project URL every 5 days so the free tier does not pause.
3. **Bootstrap**: set `MASTERADMIN_EMAIL` and run `pnpm bootstrap:masteradmin` with Admin credentials. Optionally `pnpm seed --yes`.
4. **Web hosting (Cloud Run / Node VPS)**: build and run `apps/web` (`pnpm install --frozen-lockfile && pnpm --filter @eee/web build && pnpm --filter @eee/web start`) behind a reverse proxy or Cloud Run service allowing multipart request bodies up to `15 MiB` (see ADR 0006 — platforms with a 4.5 MB request body cap such as Vercel reject large original photo uploads before compression runs). Set the production env (`DATA_SOURCE=firestore`, `AUTH_MODE=firebase`, `NEXT_PUBLIC_AUTH_MODE=firebase`, Supabase + Firebase secrets above), and add your production domain to Firebase Auth authorised domains and to the reCAPTCHA key.
5. CI (`.github/workflows/ci.yml`) runs the quality gates, e2e and the rules check on every push/PR; Dependabot keeps dependencies current.
6. **Firestore indexes/rules** deploy automatically from `.github/workflows/firebase-deploy.yml` when `firebase/*` changes land on `dev` (`eee-lab-web-dev`) or `main` (`eee-lab-web`). Set repo secrets `FIREBASE_SERVICE_ACCOUNT_DEV` and `FIREBASE_SERVICE_ACCOUNT_PROD` (service-account JSON with permission to deploy Firestore indexes and rules). Manual fallback: `pnpm firebase:deploy:rules -- --project eee-lab-web-dev`.

## Known tradeoffs

- **Streamed metadata.** Next 15.5 streams `<title>`/`<meta description>` after the first flush for browsers so the skeleton shell paints immediately. Crawlers and link-preview bots (configured in `next.config.ts` → `htmlLimitedBots`) receive a blocking `<head>` with full metadata. Lighthouse uses a plain Chrome UA, so its `meta-description` audit reports a false negative (SEO 92 instead of 100).
- **Missing detail pages respond 200.** Because `(public)/loading.tsx` streams a shell before data resolves, an unknown slug renders a friendly 404 inline with `<meta name="robots" content="noindex">` instead of an HTTP 404. Bots in `htmlLimitedBots` still get `noindex` in the head.
- **Audit retention** is a scheduled purge rather than Firestore TTL because timestamps are ISO strings (sortable, human readable in exports).
- **Demo mode** exists only outside production; `/api/auth/demo` 404s when `NODE_ENV=production`.
- **Rate limiting without Upstash** is per-instance memory, which is fine for a single region but not shared across serverless instances.

## Contributing

Read `.cursor/rules/*.mdc` before changing anything. They cover the boundaries (Admin SDK only, nothing from `samples/`), security and error copy, RBAC, UI tokens and the full-width layout, the motion/Astryx layer, search and pagination, fixtures, Functions, tests and commits. Cursor applies them automatically; humans should skim `00-project-overview.mdc` first.

### Adding a feature

New content modules (for example `workshops`, `case-studies`) are generated, not hand-copied, so they land in the same shape and in every registry:

```
pnpm scaffold:feature workshops                       # add --dry-run to preview
pnpm scaffold:feature case-studies --singular=case-study
```

The generator creates the Zod schema, the feature folder (`*.repo.ts`, `*.domain.ts` with a unit test, `actions.ts`, `params.ts`, components), the public list and detail pages with skeletons, the cursor-paginated API routes, and the admin list, create and edit pages. It also registers the collection (`COLLECTIONS`), RBAC permissions (`<name>:draft | publish | delete`), the cache tag, the query keys, the admin navigation entry and the Firestore composite indexes. The run is validated first and aborts without touching anything if a name or anchor conflicts. Search, seed data and Cloud Function triggers are opt-in follow-ups; the checklist is in `.cursor/rules/feature-module.mdc`.

## Architecture decisions

See `docs/adr/`:

- [0001 — Admin SDK only, deny-all rules](docs/adr/0001-admin-sdk-only.md)
- [0002 — Session JWT cookie + custom claims](docs/adr/0002-session-jwt.md)
- [0003 — Firestore-native search tokens](docs/adr/0003-firestore-native-search.md)
- [0004 — Memory data source and demo auth](docs/adr/0004-memory-and-demo-mode.md)
- [0005 — Hybrid sign-up](docs/adr/0005-hybrid-signup.md)
- [0006 — Server-side image pipeline & 2 MB cap](docs/adr/0006-server-side-image-pipeline.md)
- [0007 — Automated Alumni transition (cron + grace window)](docs/adr/0007-automated-alumni-transition.md)
- [0008 — Real-time Socket.IO notifications (Student, Teacher, Alumni)](docs/adr/0008-realtime-notifications-socketio.md)
