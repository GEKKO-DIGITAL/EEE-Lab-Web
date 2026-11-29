# ADR 0007 — Automated Alumni transition (scheduled job + student grace window)

**Status:** accepted

## Context

Department rosters drift quickly when faculty must manually move graduating students into the Alumni section every academic year (SRS §2.2). At the same time, blind bulk promotion on a fixed calendar date can misclassify students who have a year gap, extra semester, or delayed thesis defense.

We also need to avoid requiring students to upload provisional graduation certificates (which are often issued months after final exams) and prevent split-brain drift between `people/{id}.type` (public directory identity) and `users/{uid}.role` (portal RBAC permissions).

## Decision

- **Backend Graduation Year derivation at sign-up (`packages/schemas/src/graduation.ts`, `features/auth/service.ts`):**
  - Sign-up forms stay minimal (`Student ID` and `Batch` / `Graduated` — no extra Expected Graduation input cluttering sign-up).
  - The backend automatically derives `requestedGraduationYear` via `deriveGraduationYearFromSignUp`: for students, 4-digit/2-digit Batch `+ 4` or fallback to IIUC Student ID admission year (`C221022` → `2022 + 4 = 2026`, `c241322` → `2024 + 4 = 2028`); for alumni, their entered graduation year or Student ID admission year `+ 4`.
  - Registration approval persists `graduationYear` onto both student and alumni directory records (including backfilling `null` on linked existing profiles, with an optional reviewer override in `ApproveDialog`).
- **Daily scheduled transition on Cloud Run / Cloud Scheduler (`apps/functions/src/scheduled.ts`):**
  - `transitionGraduatedStudentsDaily` runs daily at `02:00 Asia/Dhaka` (`asia-south1`, Firebase Functions v2 `onSchedule` backed by Cloud Run + Cloud Scheduler). No public HTTP `/api/cron` endpoint is exposed.
  - Eligible students are queried with `type == "student"` and `1950 <= graduationYear < getDhakaYear(now)` (strict `<` so the Class of `2026` graduates on Jan 1, `2027`, never prematurely during their final year), paginated via `startAfter` cursors.
  - Each transition updates `people/{id}.type = "alumni"` (triggering `onPersonWritten` to update `stats` and `searchDocs`), auto-closes any open pending graduation request, and — **only if the linked `users/{uid}.role === "student"`** (never demoting `teacher` or admin roles) — updates `users/{uid}.role = "alumni"`, increments `sessionVersion`, syncs Firebase Auth custom claims, and revokes refresh tokens inside isolated per-user `try/catch` blocks.
  - Every run that moves `>= 1` student writes a single `writeSystemAudit` summary (`people.alumni-transition`).
- **Student grace-window banner & year-gap protection (`graduationRequests/{personId}`):**
  - Stored in a dedicated private collection (`COLLECTIONS.graduationRequests`) so private reasons and review notes never appear in `people` or `personPublicSchema`.
  - During a student's expected graduation year (`graduationYear <= currentYear`), `/portal` and `/portal/profile` show a grace banner with two options:
    1. **Early Alumni upgrade** (non-image academic proof: final completed semester, thesis/capstone title, supervisor, optional current position/organization, confirmation checkbox).
    2. **Year-gap extension** (`+1..+3` years cap, reason), reviewed by admins at `/portal/admin/graduations`.
  - A pending `extend` request pauses automatic transition up to a **fixed 60-day calendar backstop** anchored to `Jan 1 of (graduationYear + 1)` (never `request.createdAt`), and rejected extensions cannot be re-submitted for the same graduation year — closing the timer-reset abuse loophole. Student request actions are rate-limited (`graduation: 5 / 10 m`) and derive `personId` strictly from the live session user.
- **Role/profile consistency & revert guard:**
  - Switching `student ↔ alumni` in People Edit, Accounts, Graduation approval, or Cron keeps `people/{id}.type` and `users/{uid}.role` aligned (only for `student`/`alumni` accounts) and bumps `sessionVersion`.
  - Switching a profile or account back to `student` with a past `graduationYear < currentDhakaYear` is blocked with a validation error so the nightly job cannot silently re-transition them the next morning.
- **Master Control operational trigger (`/portal/admin/system`):**
  - `masteradmin`-only preview and **"Run transition now"** Server Action (`requireRole("masteradmin")`) lets platform owners preview and execute the exact same idempotent pass on demand in both Firestore and Demo Mode.

## Consequences

- Normal graduations require zero faculty effort; department reviewers only handle early-upgrade and year-gap exceptions.
- Public directory DTOs and search projections stay completely free of private student extension notes.
- Two new composite indexes (`people: type ASC, graduationYear ASC` and `graduationRequests: status ASC, createdAt ASC/DESC`) must be deployed via `pnpm firebase:deploy:rules`.
