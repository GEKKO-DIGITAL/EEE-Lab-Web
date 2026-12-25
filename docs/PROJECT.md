# MRSL portal: project summary

Website and member portal for the **Materials Research and Simulation Lab (MRSL)**, Department of
EEE, International Islamic University Chittagong (IIUC). This page is the quick orientation for
teammates (and for AI assistants working in the repo). It contains no secrets.

## Stack

- pnpm + Turborepo monorepo. The app is in `apps/web`; shared packages are in `packages/*`:
  `schemas` (Zod), `rbac` (roles) and `search`.
- Next.js 15 (App Router) with React 19, Tailwind CSS v4 and shadcn/ui components.
- Firebase: Auth plus Firestore. Rules and indexes live in `firebase/`.
- Hosting on Vercel, project `mrsl-portal` (team qbitkernels).

## Environments

| Branch | URL                                                   | Firebase project   | Who uses it   |
| ------ | ----------------------------------------------------- | ------------------ | ------------- |
| `dev`  | https://mrsl-portal-git-dev-qbitkernels.vercel.app    | `eee-lab-web-demo` | the team      |
| `main` | https://mrsl-portal.vercel.app (custom domain coming) | `eee-lab-web`      | real visitors |

Previews sit behind Vercel deployment protection, so sign in to Vercel to open them. Vercel env vars
are set per target: Preview points at the dev Firebase project and Production at the prod one.

## Workflow

1. Branch from `dev` and open a PR into `dev`. CI runs typecheck, lint, unit tests and the format
   check.
2. Merge when CI is green, then check the change on the dev site.
3. Merge `dev` into `main` only after everything is tested on dev and a release is agreed.
4. Commits use conventional messages (commitlint) and carry no AI co-author trailers.

## Common commands (repo root)

```bash
pnpm install
pnpm dev            # local app on http://localhost:3000
pnpm typecheck && pnpm lint && pnpm test && pnpm format:check
```

These run in `apps/web` and need `.env.local` or env vars pointing at the right project:

```bash
pnpm seed           # seed demo content
pnpm import:mrsl    # import the lab's member list
pnpm test-accounts --out ../../secrets/dev-test-accounts.md --yes   # dev only, see below
pnpm seed:dev-content --yes   # dev only: real papers (ORCID), research areas, news, About text
```

Deploy Firestore rules and indexes:

```bash
npx firebase-tools deploy --config firebase/firebase.json \
  --only firestore:rules,firestore:indexes --project eee-lab-web-demo
```

Pushes to `dev` / `main` that touch `firebase/` also run
`.github/workflows/firebase-deploy.yml`, which deploys the same rules + indexes to
`eee-lab-web-demo` or `eee-lab-web` automatically (needs GitHub secrets
`FIREBASE_SERVICE_ACCOUNT_DEV` / `FIREBASE_SERVICE_ACCOUNT_PROD`).

## Secrets

Everything sensitive lives in `secrets/` at the repo root. The folder is gitignored and excluded
from Vercel uploads, so nothing in it is in the repo: ask a maintainer for the files you need. Never commit keys, and never paste
them into chat or issues.

## Local setup against dev (for teammates)

To run the app locally on the same data as the dev site:

1. Get `secrets/env.dev.local` from a maintainer, privately. It contains the dev server key, so
   it never goes in git, chat, email bodies or issues.
2. Copy it to `apps/web/.env.local`.
3. Run `pnpm install`, then `pnpm dev`, and open http://localhost:3000.
4. Sign in with the dev test accounts below.

Local changes write to the real dev database that the dev site also uses. That is fine for testing,
but don't delete shared content. The file only reaches `eee-lab-web-demo`, never production.

## Dev test accounts

There are three shared accounts on the **dev** site only: Admin (full access), Student and Alumni.
The student and alumni accounts each own a hidden test profile, so editing never touches a real
member's page.

- The credentials are in `secrets/dev-test-accounts.md`. Share them privately.
- `pnpm test-accounts` recreates them with fresh passwords. It refuses to run against any project
  that isn't `-dev` or `-demo`.

## Home page content (all from the dashboard)

Every home section reads live data and stays hidden until it has content, so the dev site can be
filled with real content from the dashboard to test it end to end.

| Section                    | Where to edit it                                                      |
| -------------------------- | --------------------------------------------------------------------- |
| Hero title and subtitle    | Admin → Site settings → Landing page                                  |
| "Latest" news band         | Admin → News (the three newest published items scroll under the hero) |
| About the lab              | Admin → Site settings → About the lab (text, year, methods and tools) |
| Leadership and messages    | Admin → People → edit a person: leadership group, rank, home message  |
| Research areas             | Admin → Research                                                      |
| Highlights                 | Admin → Papers → mark a paper "featured"                              |
| Upcoming events            | Hidden while the events section is switched off in `@eee/rbac`        |
| Students and alumni        | Admin → People (supervisor, batch, country, current position)         |
| Recent papers, latest news | Admin → Papers / News                                                 |
| Collaborations             | Admin → Site settings → Research collaborations (national / intl.)    |

## UI notes

- **Intro.** On the first visit a melt cools into a hexagonal crystal, the MRSL mark assembles,
  and then it flies into the header logo. It plays once per browser session and never for
  reduced-motion visitors. Code: `components/brand/intro-splash.tsx` plus the intro block in
  `styles/globals.css`.
- **Hero lattice.** `components/eee/lattice-canvas.tsx` draws a watermark-faint crystal whose
  atoms twinkle softly. Atoms near the pointer are nudged aside and spring back on their bonds
  inside a small gold patch, and a click sends a phonon wave.
- **Intro handover.** While the intro plays, the page (or the home skeleton, if it is still
  streaming) waits just below its place and settles in as the mark docks. The home fallback is
  `HomeSkeleton` in `components/shared/skeletons.tsx`, the same blue hero band and section sizes.
- **Motion.**
  - Cards and section headings reveal one after another on scroll
    (`components/shared/scroll-reveal.tsx`, Web Animations API, hydration-safe).
  - The hero stats count up.
  - Cards get a cursor spotlight (`.glow-card`).
- **Organizational structure.** `/leadership/advisory-board` shows A. Advisory Board (VC chairs, the
  rest are members). `/leadership/board-of-directors` shows B. the two Joint Directors (with staff
  IDs), C. Research
  Management and Coordination and D. Research Personnel. C and D list every position from
  `LAB_ROLE_TIERS` in `@eee/schemas`; an admin assigns one per person (Admin → People → "MRSL
  position"), and empty positions read "To be announced".
- **Collaboration.** The home page shows national and international collaborators side by side
  (Admin → Site settings → Research collaborations) and always invites new partners.
- **Leadership.** The Advisory Board is shown by precedence (`rank`): the Vice-Chancellor on top,
  then the Pro-VC and Treasurer, then the rest, with no numbering. Each message sits inside its
  leader's card (`components/cards/leader-card.tsx`).
- **Labels.** `personRole()` in `components/cards/person-card.tsx` is the single place that names a
  person's role (Advisory Board, Joint Director, Supervisor, Student, Alumni).
- **Theme.** Colours are tokens in `styles/tokens.css`, for light and dark.

## Status (2026-12-07)

**Dev data.** Dev (`eee-lab-web-dev`) now holds real content:

- 97 publications from the two Joint Directors' public ORCID records. Crossref supplied the
  authors, venue and abstract, lab co-authors are linked, and three papers are featured.
- 4 research areas derived from those papers.
- 4 factual news items (one pinned "this is the test site" notice).
- The About text in Site settings.

All 79 Firestore indexes are deployed to dev. Firestore rules were not redeployed this session.

**Checked with the three test accounts** (locally, against the dev database):

- Admin: dashboard and site settings.
- Student: dashboard, profile edit and save. Admin pages return 403.
- Alumni: dashboard, profile edit including position and organisation.

**Open: PR #25** ("fixes found while filling dev") into `dev` is **not merged**. Playwright
failed:

- `admin CMS › superadmin edits site settings` found no "saved" toast. This may come from the
  uncached settings read added in this PR, so check it first.
- Two other tests timed out, which looks like CI flakiness: notifications on mobile, and contact.
- Fix the failure, re-run, and merge only when every check passes.

What PR #25 contains:

- The missing ascending `broadcastNotifications` index (`targetRooms` + `createdAt`). Without it,
  member portal pages crash on a fresh database. Check that production has it before release.
- An uncached admin settings read.
- A one-time Firestore `settings()` call.
- The home "Upcoming" section hidden while events are off.
- `seed:dev-content`.

**Still to do before release:**

- Replace or approve the draft leader messages. The Dean's message is the official text; the
  others are drafts.
- Firebase Storage is not enabled on dev, so image uploads (photos, news covers) can't be tested
  yet.
- Decide whether local `.env.local` should point at dev instead of prod.
