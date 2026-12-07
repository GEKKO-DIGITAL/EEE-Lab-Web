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

| Branch | URL                                                   | Firebase project  | Who uses it   |
| ------ | ----------------------------------------------------- | ----------------- | ------------- |
| `dev`  | https://mrsl-portal-git-dev-qbitkernels.vercel.app    | `eee-lab-web-dev` | the team      |
| `main` | https://mrsl-portal.vercel.app (custom domain coming) | `eee-lab-web`     | real visitors |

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
```

Deploy Firestore rules and indexes:

```bash
npx firebase-tools deploy --config firebase/firebase.json \
  --only firestore:rules,firestore:indexes --project eee-lab-web-dev
```

## Secrets

Everything sensitive lives in `secrets/` at the repo root. The folder is gitignored and excluded
from Vercel uploads; see `secrets/README.md` for the file list. Never commit keys, and never paste
them into chat or issues.

## Dev test accounts

There are three shared accounts on the **dev** site only: Admin (full access), Student and Alumni.
The student and alumni accounts each own a hidden test profile, so editing never touches a real
member's page.

- The credentials are in `secrets/dev-test-accounts.md`. Share them privately.
- `pnpm test-accounts` recreates them with fresh passwords. It refuses to run against any project
  that isn't `-dev`.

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
| Upcoming events            | Admin → Events (published, public, future start date)                 |
| Students and alumni        | Admin → People (supervisor, batch, country, current position)         |
| Recent papers, latest news | Admin → Papers / News                                                 |
| Partners                   | Admin → Site settings → Partners (one per line, optional link)        |

## UI notes

- **Intro.** On the first visit a melt cools into a hexagonal crystal, the MRSL mark assembles,
  and then it flies into the header logo. It plays once per browser session and never for
  reduced-motion visitors. Code: `components/brand/intro-splash.tsx` plus the intro block in
  `styles/globals.css`.
- **Hero lattice.** `components/eee/lattice-canvas.tsx` draws a watermark-faint crystal. The
  pointer gently indents it, and a click sends a phonon wave.
- **Motion.**
  - Cards and section headings reveal one after another on scroll
    (`components/shared/scroll-reveal.tsx`, Web Animations API, hydration-safe).
  - The hero stats count up.
  - Cards get a cursor spotlight (`.glow-card`).
- **Leadership.** The Advisory Board is shown by precedence (`rank`): the Vice-Chancellor on top,
  then the Pro-VC and Treasurer, then the rest, with no numbering. Each message sits inside its
  leader's card (`components/cards/leader-card.tsx`).
- **Labels.** `personRole()` in `components/cards/person-card.tsx` is the single place that names a
  person's role (Advisory Board, Joint Director, Supervisor, Student, Alumni).
- **Theme.** Colours are tokens in `styles/tokens.css`, for light and dark.
