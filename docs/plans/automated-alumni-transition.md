# Implementation Plan — Automated Alumni Transition (Cron + Student Grace Window)

**Status:** Approved draft (ready for implementation)
**Requirement:** SRS §2.2 — _Automated Alumni Transition (Cron Job)_
**Ruleset:** Aligned with `.cursor/rules/*.mdc`

---

## 1. Objective

Capture **Batch** and **Graduation Year / Expected Graduation Year** at sign-up (with smart IIUC Student ID auto-fill) and automatically transition graduated students into the **Alumni** directory and role via a scheduled **Google Cloud Run / Cloud Scheduler** job (Firebase Functions v2 `onSchedule`), while protecting students who have a **year gap** through a Student Portal grace-window banner and lightweight admin review for exceptions.

### Out of Scope (Tracked Separately)

- Student ID card OCR extraction (parked as an additional follow-up feature).
- Automated transition emails (in-portal banner communicates status cleanly; email notifications can be layered later).

---

## 2. Current Codebase Audit

| Area                                                                                   | Current State                                                                                                                                 | Gap to Address                                                                                                                                                                                                       |
| -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/schemas/src/person.ts`                                                       | `Person.graduationYear` (`yearSchema.nullable().default(null)`) already exists and is exposed in `personPublicSchema` and `personAdminInput`. | None on `Person` itself; add private `graduationRequests` schema in `packages/schemas/src/graduation.ts`.                                                                                                            |
| `packages/schemas/src/user.ts`                                                         | `User` & `signUpInput` store `requestedRole`, `requestedStudentId`, `requestedBatch`, `note`.                                                 | Missing `requestedGraduationYear`.                                                                                                                                                                                   |
| `apps/web/src/features/auth/components/sign-up-form.tsx` & `complete-sign-up-form.tsx` | Only collect `requestedStudentId` and `requestedBatch`. Placeholder is `2019-1-60-042`.                                                       | Add `requestedGraduationYear`, IIUC ID auto-fill (`C221022` / `ET241322` → batch + `batch + 4`), and update placeholder to `ET221042 or C221022`.                                                                    |
| `apps/web/src/features/registrations/`                                                 | `personFromRequest()` sets `graduationYear: null` for students.                                                                               | Show `requestedGraduationYear` in review/approve dialogs (editable on approval) and persist to `people/{id}.graduationYear` for both students and alumni (including backfilling `null` on linked existing profiles). |
| `apps/web/src/features/people/admin-actions.ts` & `accounts/actions.ts`                | `savePersonAction` only edits `people.type`; `changeRoleAction` only edits `users.role`.                                                      | **Split-brain risk:** unify `student ↔ alumni` transitions so linked `people.type` and `users.role` stay in sync, and block reverting to `student` with a past `graduationYear`.                                     |
| `apps/web/src/app/portal/page.tsx` & `profile/page.tsx`                                | No graduation status notice or read-only expected graduation year display.                                                                    | Add read-only `Expected graduation` on `/portal/profile` and grace-window banner + dialogs on `/portal`.                                                                                                             |
| `apps/web/src/app/portal/admin/system/page.tsx`                                        | Shows stats, export, and environment info.                                                                                                    | Add `masteradmin` Alumni Transition preview (eligible count) + manual **"Run transition now"** trigger (works in Demo Mode & Firestore).                                                                             |
| `apps/functions/src/scheduled.ts` & `triggers/firestore.ts`                            | `onPersonWritten` already shifts `stats` (`students -1`, `alumni +1`) and re-syncs `searchDocs` on `student → alumni`.                        | Add `transitionGraduatedStudentsDaily` scheduled function + pure `graduation.ts` rules + Firestore composite index.                                                                                                  |
| `apps/web/src/lib/fixtures/generate.ts`                                                | Student fixtures set `graduationYear: null`.                                                                                                  | Compute deterministic `graduationYear: Number(batch) + 4` for students without changing RNG draw order.                                                                                                              |

---

## 3. Core Rules & Safeguards (All 8 Verified Gaps Addressed)

| #   | Risk / Gap                                                             | Built-In Safeguard                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| --- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Split-brain drift (`people.type` vs `users.role`)**                  | Shared transition/sync helper updates **both** `people/{id}.type` and linked `users/{uid}.role` (ONLY when `user.role` is `"student"` or `"alumni"` — never demoting `teacher`/`admin`/`superadmin`/`masteradmin`), increments `sessionVersion`, and syncs Firebase Auth claims + revokes refresh tokens. Applied in Cron, Graduation Request approval, `savePersonAction`, and `changeRoleAction`.                                                                                                                                |
| 2   | **Infinite re-transition loop after admin revert**                     | `savePersonAction` validates: if `type === "student"` and `graduationYear !== null && graduationYear < currentDhakaYear`, return a field validation error requiring the admin to update `graduationYear` to `>= currentDhakaYear` first.                                                                                                                                                                                                                                                                                           |
| 3   | **Private year-gap reason leaking publicly**                           | Graduation & extension requests live in a dedicated private collection `graduationRequests/{personId}` (added to `COLLECTIONS`), completely isolated from `people` and `personPublicSchema`.                                                                                                                                                                                                                                                                                                                                       |
| 4   | **Abuse or forgotten pending extension (60-day timer reset loophole)** | Max 1 active `pending` request per student; extension capped at `+1` to `+3` years (`graduationYear + 1` .. `graduationYear + 3`); **fixed** 60-day backstop computed from **Jan 1 of `graduationYear + 1`** (i.e. March 2) rather than `request.createdAt`, so re-submitting can NEVER reset the clock; once an admin explicitly **rejects** an extension for `currentGraduationYear`, the student cannot re-submit another extension for that same year; plus `assertRateLimit("graduation", user.uid)` (`5 / 10m`) blocks spam. |
| 5   | **Race condition between student request & nightly cron**              | Whenever the Cron or an admin transitions a student to Alumni, any open `pending` `graduationRequests/{personId}` doc is automatically marked `auto_completed`; admin approve/reject re-verifies `person.type === "student"` and `request.status === "pending"` server-side.                                                                                                                                                                                                                                                       |
| 6   | **Student ID auto-fill false positives**                               | Parse `^[A-Za-z]{1,3}(\d{2})\d{3,}$` (e.g. `C221022`, `ET241322`) and `^(20\d{2})[-/]` only when the derived admission year is within `[1995, currentYear + 1]`; never overwrite `requestedBatch` or `requestedGraduationYear` once manually edited (`dirtyFields`).                                                                                                                                                                                                                                                               |
| 7   | **Unsubmitted student project drafts**                                 | Published/submitted projects remain intact; Alumni lose `projects:submit` per RBAC. The **"I've graduated — upgrade now"** dialog shows a clear notice reminding students to submit any draft projects first.                                                                                                                                                                                                                                                                                                                      |
| 8   | **Partial batch failure / unregistered students in Cron**              | Directory-only students (`userUid === null`) still transition `people/{id}.type = "alumni"`. Per-user Firebase Auth `setCustomUserClaims` / `revokeRefreshTokens` calls are wrapped in isolated `try/catch` (logging a warning and recording `skippedAuthSync` in the audit summary) so one broken Auth record never aborts the batch.                                                                                                                                                                                             |
| 9   | **IDOR & business-logic bypass on student actions**                    | Student request actions NEVER accept `personId` or `status` from client input — always derive `personId` from `getCurrentUser().personId`, verify `user.role === "student"`, `person.userUid === user.uid`, `person.type === "student"`, and `person.graduationYear !== null && person.graduationYear <= currentDhakaYear` (blocks 1st–3rd year students calling the action directly).                                                                                                                                             |
| 10  | **Privilege escalation on manual cron & admin actions**                | `runAlumniTransitionNowAction` enforces `requireRole("masteradmin")` (matching `/portal/admin/system`'s `min: "masteradmin"` route policy — NOT `settings:edit` which allows `superadmin`). `approveGraduationRequestAction` / `rejectGraduationRequestAction` enforce `requirePermission("registrations:review")` + `outranks(actor.role, linkedUser.role)` when a linked user exists. Scheduled Cloud Function uses authenticated Cloud Scheduler → Cloud Run OIDC (zero public `/api/cron` endpoint).                           |
| 11  | **Mass assignment & injection**                                        | Strict Zod schemas with explicit field allow-lists and tight bounds (`finalSemester`, `thesisTitle` ≤ 200, `supervisorName` ≤ 100, `reason` 10–600, `declarationConfirmed: z.literal(true)`); server overwrites `status`, `personId`, `userUid`, and timestamps; React text rendering only (zero `dangerouslySetInnerHTML`).                                                                                                                                                                                                       |

---

## 4. Phased Implementation Plan

### Phase 1 — Shared Schemas & Domain Helpers (`packages/schemas`)

1. **`packages/schemas/src/user.ts`**:
   - Add `requestedGraduationYear: yearSchema.nullable().default(null)` to `userSchema`.
   - Add `requestedGraduationYear: z.coerce.number().int().min(1980).max(2100)` to `signUpInput`.
2. **`packages/schemas/src/graduation.ts`** (exported from `packages/schemas/src/index.ts`):
   - Add `graduationRequests: "graduationRequests"` to `COLLECTIONS`.
   - Define `graduationRequestKind` (`"upgrade" | "extend"`), `graduationRequestStatus` (`"pending" | "approved" | "rejected" | "auto_completed"`), and `graduationRequestSchema`:
     - `id` (equals `personId` — enforces 1 active doc per student, O(1) lookup)
     - `personId`, `personSlug`, `personName`, `studentId`, `batch`, `currentGraduationYear`, `userUid`
     - `kind`: `"upgrade"` | `"extend"`
     - `status`: `"pending" | "approved" | "rejected" | "auto_completed"`
     - Upgrade fields (non-image academic proof):
       - `finalSemester`: e.g. `"Spring 2026"` / `"Autumn 2026"` (optional when `kind === "extend"`, required when `kind === "upgrade"`)
       - `thesisTitle`: short/medium text (required for `"upgrade"`)
       - `supervisorName`: short text (required for `"upgrade"`)
       - `currentPosition`, `currentOrganization`: optional (copied to `Person` on approval)
       - `declarationConfirmed`: boolean (`true` required for `"upgrade"`)
     - Extension fields:
       - `requestedGraduationYear`: `yearSchema` (required for `"extend"`, validated `> currentGraduationYear` and `<= currentGraduationYear + 3`)
       - `reason`: text (required for `"extend"`, 10–600 chars)
     - Review metadata: `reviewedBy`, `reviewedAt`, `reviewNote`, `createdAt`, `updatedAt`.
   - Export `graduationUpgradeInput` and `graduationExtendInput` Zod schemas for form/action validation.
   - Export pure shared helpers (used by both `apps/web` and `apps/functions`):
     - `parseStudentIdAdmissionYear(studentId: string, currentYear: number): number | null`
     - `getDhakaYear(now?: Date): number`
     - `DEFAULT_PROGRAM_YEARS = 4`
     - `EXTENSION_GRACE_PAUSE_DAYS = 60`
     - `shouldAutoTransitionStudent(person, pendingRequest, now): boolean`

---

### Phase 2 — Sign-Up, Pending, Profile & Registration Approval (`apps/web`)

1. **Sign-Up Forms** ([sign-up-form.tsx](file:///D:/Gekko%20Digital/EEE/EEE-Lab-Web/apps/web/src/features/auth/components/sign-up-form.tsx), [complete-sign-up-form.tsx](file:///D:/Gekko%20Digital/EEE/EEE-Lab-Web/apps/web/src/features/auth/components/complete-sign-up-form.tsx)):
   - Update Student ID placeholder to `e.g. ET221042 or C221022`.
   - Keep **Batch** (`2022`) and add **Expected graduation year** (for `student`) / **Graduation year** (for `alumni`).
   - On `requestedStudentId` change: call `parseStudentIdAdmissionYear()`; if valid and fields are not user-dirty, auto-fill `requestedBatch` (`"2022"`) and `requestedGraduationYear` (`2026`).
   - Also if user edits `requestedBatch` directly to a 4-digit year (`2022`) and `requestedGraduationYear` is not manually dirtied, auto-update `requestedGraduationYear` to `batch + 4`.
2. **Auth Service & Pending Page** ([service.ts](file:///D:/Gekko%20Digital/EEE/EEE-Lab-Web/apps/web/src/features/auth/service.ts), [pending/page.tsx](file:///D:/Gekko%20Digital/EEE/EEE-Lab-Web/apps/web/src/app/portal/pending/page.tsx)):
   - Persist `requestedGraduationYear` in `signInWithIdToken` and `completeSignUp`.
   - Display `Expected graduation` / `Graduation year` on `/portal/pending`.
3. **Registration Queue & Approval** ([registration-queue.tsx](file:///D:/Gekko%20Digital/EEE/EEE-Lab-Web/apps/web/src/features/registrations/components/registration-queue.tsx), [actions.ts](file:///D:/Gekko%20Digital/EEE/EEE-Lab-Web/apps/web/src/features/registrations/actions.ts)):
   - Show `requestedGraduationYear` in the queue list and approval dialog (with optional admin override input).
   - Update `personFromRequest()` to save `graduationYear` for **both** students and alumni, and backfill `graduationYear` on linked existing profiles when currently `null`.
4. **Student Profile Header** ([profile/page.tsx](file:///D:/Gekko%20Digital/EEE/EEE-Lab-Web/apps/web/src/app/portal/profile/page.tsx)):
   - Show read-only `Expected graduation` (for students) / `Graduated` (for alumni) next to Student ID and Batch.

---

### Phase 3 — Graduation Requests, Student Grace Banner & Admin Queue (`apps/web`)

1. **Repository & Sync Helper** (`apps/web/src/features/graduation/`):
   - `graduation.repo.ts`: `getGraduationRequest(personId)`, `listPendingGraduationRequests()`, `countPendingGraduationRequests()`, `saveGraduationRequest(doc)`, `updateGraduationRequest(personId, patch)`.
   - `transition.ts`:
     - `syncLinkedRoleForPersonType(person, nextType, now)`: keeps `people.type` and `users.role` in sync for `student ↔ alumni`, increments `sessionVersion`, syncs claims & revokes sessions (Firestore mode), never downgrades staff roles.
     - `runAlumniTransitionPass(actor?)`: shared runner used by `/portal/admin/system` manual trigger (both Demo Mode & Firestore) — applies `shouldAutoTransitionStudent()`, updates `people`, `users`, `searchDocs`, `stats`, resolves open requests, writes audit log, and revalidates Next.js cache tags.
2. **Server Actions** (`apps/web/src/features/graduation/actions.ts`):
   - `submitGraduationUpgradeAction(input)` — student (`profile:edit-own`, verified `person.type === "student"` and `graduationYear !== null && graduationYear <= currentDhakaYear`), creates `graduationRequests/{personId}` (`kind: "upgrade"`), audits, revalidates `/portal`.
   - `submitGraduationExtendAction(input)` — student, validates `+1..+3` year cap, creates `graduationRequests/{personId}` (`kind: "extend"`), audits, revalidates `/portal`.
   - `approveGraduationRequestAction({ personId })` — admin (`registrations:review` or `people:edit`):
     - If `upgrade`: transitions `people/{id}` to `alumni` (+ copies optional `currentPosition`/`currentOrganization`), syncs linked `users/{uid}` role + `sessionVersion` + claims, updates `searchDocs` & `stats`, marks request `approved`, audits, revalidates caches.
     - If `extend`: updates `people/{id}.graduationYear = req.requestedGraduationYear`, marks request `approved`, audits, revalidates caches.
   - `rejectGraduationRequestAction({ personId, reviewNote })` — admin, marks request `rejected` with note, audits, revalidates `/portal` and admin queue.
   - `runAlumniTransitionNowAction()` — `masteradmin` (`requireRole("masteradmin")` — matching `/portal/admin/system`), runs `runAlumniTransitionPass(actor)` on demand.
   - Add `graduation: { tokens: 5, window: "10 m" }` bucket in `apps/web/src/lib/security/rate-limit.ts` and call `assertRateLimit("graduation", user.uid)` on student request actions.
3. **Sync Fixes in Existing Admin Actions**:
   - [people/admin-actions.ts](file:///D:/Gekko%20Digital/EEE/EEE-Lab-Web/apps/web/src/features/people/admin-actions.ts):
     - Block saving `type === "student"` when `graduationYear !== null && graduationYear < currentDhakaYear`.
     - Sync linked `users/{uid}.role` when `type` switches `student ↔ alumni`.
     - Auto-close any pending `graduationRequests/{personId}` when an admin manually changes `student → alumni`.
   - [accounts/actions.ts](file:///D:/Gekko%20Digital/EEE/EEE-Lab-Web/apps/web/src/features/accounts/actions.ts):
     - When `changeRoleAction` switches a linked account between `student ↔ alumni`, keep `people/{personId}.type` aligned if it was `student` or `alumni` (never rewriting `teacher`/`staff`).
4. **Student Portal UI**:
   - `apps/web/src/features/graduation/components/graduation-banner.tsx`:
     - Shown on [portal/page.tsx](file:///D:/Gekko%20Digital/EEE/EEE-Lab-Web/apps/web/src/app/portal/page.tsx) (and [portal/profile/page.tsx](file:///D:/Gekko%20Digital/EEE/EEE-Lab-Web/apps/web/src/app/portal/profile/page.tsx)) when `person.type === "student"` and `person.graduationYear !== null && person.graduationYear <= currentDhakaYear`.
     - Renders:
       - Active grace prompt with **"I've graduated — upgrade now"** dialog (Final Semester, Thesis Title, Supervisor, optional Current Position & Organization, declaration checkbox, draft-project reminder) and **"I have a year gap — still studying"** dialog (new year `+1..+3`, reason).
       - Pending state banner when a request is awaiting admin review.
       - Rejected state banner showing the admin's note and allowing re-submission if needed.
5. **Admin Portal UI**:
   - Add **"Graduation requests"** queue page at `/portal/admin/graduations` (covered by `/portal/admin` route policy, guarded with `requirePermission("registrations:review")`) + sidebar item & live badge count in `portal-sidebar.tsx` and `features/portal/badges.ts`.
   - Add **Alumni Transition** card to [portal/admin/system/page.tsx](file:///D:/Gekko%20Digital/EEE/EEE-Lab-Web/apps/web/src/app/portal/admin/system/page.tsx) showing currently eligible student count + **"Run transition now"** button.
6. **Fixtures & Demo Readiness** ([generate.ts](file:///D:/Gekko%20Digital/EEE/EEE-Lab-Web/apps/web/src/lib/fixtures/generate.ts)):
   - Give student fixtures deterministic `graduationYear: Number(batch) + 4` (keeps existing RNG draws unchanged). Because student batches span `2021..2025` and the current year is `2026`, this naturally gives Demo Mode:
     - `2021` batch students (`graduationYear: 2025`) → immediately eligible for testing the **"Run transition now"** cron pass!
     - `2022` batch students (`graduationYear: 2026`) → immediately in the **grace window**, showing the Student Portal banner right away!
     - `2023–2025` batch students (`2027–2029`) → normal active students with no banner!

---

### Phase 4 — Scheduled Cloud Function & Firestore Index (`apps/functions`, `firebase/`)

1. **Firestore Composite Index** ([firestore.indexes.json](file:///D:/Gekko%20Digital/EEE/EEE-Lab-Web/firebase/firestore.indexes.json)):
   - Add composite index on `people`: `type` (`ASCENDING`) + `graduationYear` (`ASCENDING`).
   - Add composite index on `graduationRequests`: `status` (`ASCENDING`) + `createdAt` (`ASCENDING`).
2. **Scheduled Job** ([scheduled.ts](file:///D:/Gekko%20Digital/EEE/EEE-Lab-Web/apps/functions/src/scheduled.ts)):
   - Add `transitionGraduatedStudentsDaily` (`schedule: "every day 02:00"`, `timeZone: "Asia/Dhaka"`):
     1. Compute `currentYear = getDhakaYear(now)`.
     2. Query `people` where `type == "student"` and `graduationYear < currentYear`, ordered by `graduationYear asc`, paginated in chunks `<= 400`.
     3. For each batch, check `graduationRequests/{personId}`:
        - Skip if `shouldAutoTransitionStudent(person, req, now)` returns `false` (e.g., fresh pending `"extend"` request within 60-day pause window).
        - Update `people/{id}`: `{ type: "alumni", updatedAt: now }` (triggers `onPersonWritten` for `stats` + `searchDocs`).
        - If an open `graduationRequests/{personId}` exists (`status === "pending"`), mark it `{ status: "auto_completed", updatedAt: now }`.
        - If `person.userUid` is set, read `users/{uid}`: if `user.role === "student"`, update `users/{uid}` (`role: "alumni"`, `sessionVersion: FieldValue.increment(1)`, `updatedAt: now`), lazy-import `firebase-admin/auth` to `setCustomUserClaims` + `revokeRefreshTokens` inside isolated `try/catch`.
     4. If `>= 1` student transitioned, write a `writeSystemAudit({ action: "people.alumni-transition", ... })` summary (`transitionedPeople`, `transitionedAccounts`, `skippedExtensions`, `skippedAuthSync`, `cutoffYear`).
   - Export `transitionGraduatedStudentsDaily` in [index.ts](file:///D:/Gekko%20Digital/EEE/EEE-Lab-Web/apps/functions/src/index.ts) and update [index.test.ts](file:///D:/Gekko%20Digital/EEE/EEE-Lab-Web/apps/functions/src/index.test.ts).

---

### Phase 5 — Automated Tests, Live Security / Penetration Test & Docs

1. **Automated Unit & Integration Tests (Vitest):**
   - `@eee/schemas`: Student ID parser (`C221022`, `ET241322`, `2019-1-60-042`, out-of-range/invalid), `getDhakaYear` New Year boundary, `shouldAutoTransitionStudent` (strict `<`, `null`, fixed 60-day pause from Jan 1 of `graduationYear + 1`, expired pause, rejected extension, non-student).
   - `@eee/functions`: export list assertion + scheduled graduation handler behavior (eligible transition, 60-day extension pause, staff role preservation, directory-only student `userUid: null`, isolated Auth sync error resilience, audit summary).
   - `@eee/web`: sign-up `requestedGraduationYear` validation, registration approval propagation, IDOR & premature-request rejection, extension `+3` cap & post-rejection re-submit block, rate-limit check, admin revert past-year guard, split-brain role sync, double-approve conflict, `masteradmin`-only guard on manual cron, and `runAlumniTransitionPass` idempotency.
2. **Live End-to-End & Penetration Test Suite (against running production build):**
   - **RBAC & Route Bypass:** Anonymous, `pending`, `student`, `alumni`, and `teacher` sessions hitting `/portal/admin/graduations` and `/portal/admin/system` are blocked/redirected; `superadmin` cannot execute `masteradmin`-only manual transition trigger.
   - **IDOR & Business-Logic Bypass:** Direct server-action attempts by a non-grace-window student, a spoofed `personId`, an oversized `+10` year extension, a re-submitted extension after rejection, or extra mass-assigned fields (`role`, `status`) all fail cleanly with zero state mutation.
   - **Public Privacy Leak Audit:** Fetch live `/people` and `/people/[slug]` HTML for a student with a pending/rejected graduation request and assert zero occurrence of `reason`, `reviewNote`, `thesisTitle`, `userUid`, or `graduationRequest` strings.
   - **End-to-End Cron & Idempotency Probe:** Trigger live transition pass as `masteradmin` → verify overdue `2021` batch students (`graduationYear: 2025`) move to Alumni, `2022` batch (`graduationYear: 2026`) stay Students in grace window, pending extension stays paused, `stats` & `searchDocs` update, and running a second pass transitions `0` records.
   - **Session Invalidation & Revert Guard:** Verify transitioned account's `sessionVersion` increments (invalidating old cookie) and admin reverting `Alumni → Student` with a past `graduationYear` is blocked until year is updated.
3. **Documentation:**
   - `docs/adr/0007-automated-alumni-transition.md`
   - Update `README.md` (Scheduled Functions table & sign-up fields).
4. **Full Verification Gates:**
   - `prettier --check`, `eslint`, `tsc --noEmit`, `vitest`, `pnpm --filter @eee/functions build`, `pnpm --filter @eee/web build`, plus live pentest script (cleaned up after passing).
