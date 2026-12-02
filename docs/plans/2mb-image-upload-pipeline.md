# Implementation Plan — 2 MB Cap & Server-Side Image Compression Pipeline

**Status:** Implemented
**Requirement:** SRS §2.1 — _2 MB Upload Cap & Background/Server Compression_
**Ruleset:** Aligned with `.cursor/rules/*.mdc`

---

## 1. Objective

Enforce a strict **2 MB (`2 * 1024 * 1024` bytes) stored-file ceiling** across every image upload surface in the platform.

- Users may select large original photos (for example a 10 MP / 6–8 MB smartphone JPEG).
- **All validation, orientation correction, EXIF/GPS stripping, resizing, and compression happen on the server** using `sharp` before anything is written to storage.
- The browser performs **no compression** — it uploads the original file (up to a 15 MB intake ceiling) and receives only an opaque `mediaId` + preview URL (never raw storage paths).

---

## 2. Current Codebase Audit

| Section                            | Storage field                                 | Current upload support                                                | Current cap                     |
| ---------------------------------- | --------------------------------------------- | --------------------------------------------------------------------- | ------------------------------- |
| Registration proof (pending users) | `users.proof.path`                            | `POST /api/registration/proof` → `putProof`                           | 4 MB, stored uncompressed       |
| Gallery photos & album cover       | `galleryAlbums/{id}/photos.path`, `coverPath` | Admin pastes `https://` URLs (`album-editor.tsx`)                     | None                            |
| Event cover                        | `events.coverPath`                            | Schema field only (`actions.ts` sets `null`)                          | None                            |
| News cover                         | `news.coverPath`                              | Schema field only                                                     | None                            |
| Project cover                      | `projects.coverPath`                          | Schema field only (`actions.ts` sets `null`)                          | None                            |
| Research area cover                | `researchAreas.coverPath`                     | Schema field only (never set)                                         | None                            |
| Person profile photo               | `people.photoPath`                            | Excluded by `.cursor/rules/ui-design-system.mdc` (`ProfileIcon` only) | N/A                             |
| Paper PDF / report / CV            | `pdfPath`, `reportPath`, `cvPath`             | No upload UI yet (`UPLOAD_RULES.pdf` unused)                          | Out of scope for image pipeline |

Additional findings:

- `UPLOAD_RULES` (`photo: 5 MB`, `cover: 8 MB`, `pdf: 20 MB`) and `createUploadUrl` in `apps/web/src/lib/storage.ts` are unused and contradict the 2 MB requirement.
- `sharp@0.34.5` is already present in `pnpm-lock.yaml` (via `next`), and will be added as a direct dependency of `@eee/web` and documented in `README.md`.
- Next.js Server Actions have `bodySizeLimit: "2mb"` in `apps/web/next.config.ts`, so raw image uploads use a dedicated Node.js route handler (`POST /api/uploads/image`), while entity persistence stays in `safeAction`-wrapped Server Actions.

---

## 3. Architectural Defaults & Constraints

| Decision                        | Chosen Default                             | Notes                                                                           |
| ------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------- |
| **Upload transport**            | Direct multipart `POST /api/uploads/image` | Matches SRS VPS / Cloud Run hosting (no 4.5 MB Vercel body limit).              |
| **Intake ceiling (original)**   | `15 MiB` (`15 * 1024 * 1024`)              | Covers standard 10–48 MP JPEG/PNG/WebP phone and camera photos.                 |
| **Stored ceiling (compressed)** | `2 MiB` (`2 * 1024 * 1024`)                | Guaranteed for every stored image and PDF proof.                                |
| **Output format**               | `image/webp`                               | Preserves PNG transparency, strips EXIF/GPS, strong compression ratio.          |
| **PDFs (registration proof)**   | Hard-capped at `2 MiB`                     | Cannot be lossily re-encoded like images; rejected with `too-large` over 2 MiB. |
| **Person profile photos**       | Excluded                                   | Preserves `.cursor/rules/ui-design-system.mdc` ("People are never photos").     |

---

## 4. Phased Implementation Plan

### Phase 1 — Shared Schema, Compression Engine & Storage

#### 1.1 Shared Media Schema (`packages/schemas/src/media.ts`, exported in `index.ts`)

- Rule: `data-access-firebase.mdc` (Zod in `@eee/schemas` is single source of truth).
- Define:
  - `MEDIA_MAX_BYTES = 2 * 1024 * 1024` (2 MiB stored cap)
  - `MEDIA_INTAKE_MAX_BYTES = 15 * 1024 * 1024` (15 MiB intake cap)
  - `MEDIA_KINDS = ["event-cover", "news-cover", "project-cover", "research-cover", "gallery-photo"] as const`
  - `MEDIA_LIMITS`: `{ maxEdge }` per kind (`1920` for covers, `2560` for gallery photos; registration proof uses `2000`)
  - `mediaId = z.string().regex(/^[A-Za-z0-9_-]{10,32}$/)` — opaque ID held by the client
  - `mediaUploadInput = z.object({ kind: z.enum(MEDIA_KINDS) }).strict()`
- Keep `coverPath: storagePath` unchanged on entity schemas so deterministic `picsum.photos` demo fixtures continue to pass (`content-and-fixtures.mdc`).

#### 1.2 Server-Side Image Processor (`apps/web/src/lib/media/process-image.ts`)

- Must start with `import "server-only"`.
- `sniffImageType(bytes)`: inspects magic bytes (`image/jpeg`, `image/png`, `image/webp`); never trusts browser MIME types. Shared with `apps/web/src/lib/domain/proof.ts`.
- `processImage(bytes, { maxEdge, maxBytes = MEDIA_MAX_BYTES })`:
  1. Verify non-empty and magic bytes (`image/jpeg`, `image/png`, `image/webp`). Reject GIF, HEIC, SVG, TIFF, or random bytes with `AppError("validation", ..., { userMessage: "Use a JPG, PNG or WebP image." })`.
  2. Disable sharp cache (`sharp.cache(false)`) to avoid unbounded RAM growth.
  3. Decode with `sharp(bytes, { limitInputPixels: 60_000_000, failOn: "error" })` to block pixel/decompression bombs while permitting 10–48 MP phone photos.
  4. Apply `.rotate()` to normalize EXIF orientation; omit `.withMetadata()` so EXIF/GPS data is stripped.
  5. Resize with `{ width: maxEdge, height: maxEdge, fit: "inside", withoutEnlargement: true }`.
  6. Encode WebP along quality ladder `[82, 74, 66, 58, 50]`.
  7. If still `> maxBytes` at quality 50, downscale edge by `×0.85` (floor `960px`) and retry until `bytes.length <= maxBytes`.
  8. If still `> maxBytes`, throw `AppError("too-large")`.
  9. Return `{ bytes: Uint8Array, width: number, height: number, contentType: "image/webp" }`.

#### 1.3 Generic Object Storage (`apps/web/src/lib/storage.ts`)

- Rule: `data-access-firebase.mdc` (Admin SDK only; deny-all `storage.rules` untouched).
- Add server-only object helpers backed by Firebase Admin Storage in `firestore` mode and a `globalThis` map in `memory` mode:
  - `putObject(path, bytes, contentType, metadata?)`
  - `readObject(path)`
  - `objectMeta(path)`
  - `setObjectMeta(path, metadata)`
  - `deleteObject(path)`
- Add `mediaPathOf(kind, id)` → `media/${kind}/${id}.webp` (constructed strictly on the server).
- Metadata stored on every uploaded object: `{ uploadedBy: uid, kind, committed: "false", width: String(width), height: String(height) }`.
- Update `resolveUrl(path)`:
  - `https://…` passes through (fixtures).
  - In `memory` mode, `media/<kind>/<id>.webp` resolves to `/api/media/<kind>/<id>`.
  - In `firestore` mode, resolves to a V4 signed read URL (cached 55 min).
- Keep `putProof`, `readProof`, and `deleteProof` as thin wrappers around `putObject`/`readObject`/`deleteObject`.
- Remove unused `UPLOAD_RULES.photo` / `cover` (5 MB / 8 MB) and unused `createUploadUrl` image paths (`typescript-react-conventions.mdc`: no dead code).

---

### Phase 2 — Upload Routes, RBAC Policy & Rate Limiting

#### 2.1 Upload Endpoint (`apps/web/src/app/api/uploads/image/route.ts`)

- `export const runtime = "nodejs";`
- `export const dynamic = "force-dynamic";`
- Protection layers (`security-and-errors.mdc`):
  1. `getCurrentUser()`: return `401` (`unauthenticated`) if missing, `403` (`suspended` / `pending-approval`) if not active.
  2. Parse `kind` from query/form with `mediaUploadInput` (`.strict()`).
  3. Enforce per-kind RBAC via `can(user.role, permission)`:
     - `event-cover` → `events:create`
     - `news-cover` → `news:draft`
     - `project-cover` → `projects:submit`
     - `research-cover` → `research:manage`
     - `gallery-photo` → `gallery:manage`
  4. Rate limit via `enforceRateLimit(req, "media", "media:" + user.uid)` using a new `"media"` bucket (`60` requests / `10 m` in `apps/web/src/lib/security/rate-limit.ts`) so multi-file gallery uploads don't trip the tighter `upload` bucket.
  5. Pre-check `content-length > MEDIA_INTAKE_MAX_BYTES + 64 * 1024` → `413` (`fail("too-large")`).
  6. Read `formData()`, validate `File`, run `processImage(bytes, MEDIA_LIMITS[kind])`, generate `id = newId()`, write via `putObject(mediaPathOf(kind, id), ...)` with `committed: "false"`.
  7. Return `{ ok: true, data: { mediaId: id, previewUrl, width, height, bytes: out.bytes.length } }`.
- Errors always return JSON envelopes via `toFailure`, never HTML. No raw storage paths ever leave the server.

#### 2.2 Demo Media Route (`apps/web/src/app/api/media/[kind]/[id]/route.ts`)

- Memory/demo mode only (returns `404` in `firestore` mode, where V4 signed URLs serve images).
- Validates `kind` ∈ `MEDIA_KINDS` and `id` matches `mediaId`. **Never** serves `registration-proofs/`.
- Streams bytes with `content-type: image/webp` and `cache-control: public, max-age=300`.

#### 2.3 Route Policy (`packages/rbac/src/route-policy.ts` & `rbac.test.ts`)

- Rule: `rbac-and-auth.mdc` (route access is enforced at middleware via `ROUTE_POLICIES`).
- Add `{ prefix: "/api/uploads", min: "student" }` to `ROUTE_POLICIES`.
- Add test coverage in `packages/rbac/src/rbac.test.ts`.
- `/api/media` remains intentionally public so cover images render for anonymous public visitors.

---

### Phase 3 — Migrate Registration Proof to the 2 MB Pipeline

- `apps/web/src/lib/domain/proof.ts`:
  - `PROOF_MAX_BYTES = MEDIA_MAX_BYTES` (2 MiB cap for stored proofs & PDFs).
  - `PROOF_INTAKE_MAX_BYTES = MEDIA_INTAKE_MAX_BYTES` (15 MiB intake for images).
  - Re-use magic-byte sniffing; update `checkProof` to validate type and differentiate PDF (≤ 2 MiB) vs image (≤ 15 MiB intake, compressed to ≤ 2 MiB server-side).
- `apps/web/src/features/registrations/proof.ts`:
  - Image proof → `processImage(bytes, { maxEdge: 2000 })` → stored as `image/webp` ≤ 2 MiB.
  - PDF proof → must be `<= 2 MiB`, otherwise `AppError("too-large")`.
- `apps/web/src/app/api/registration/proof/route.ts`:
  - Content-length guard raised to `PROOF_INTAKE_MAX_BYTES + 64 * 1024`.
- `apps/web/src/features/registrations/components/proof-upload.tsx`:
  - Pre-check PDF > 2 MiB or image > 15 MiB with friendly error copy.
  - Helper copy: `"JPG, PNG, WebP (optimised automatically) or PDF, up to 2 MB"`.
- Update `apps/web/src/lib/domain/proof.test.ts`.

---

### Phase 4 — Shared Upload UI Component

- Create `apps/web/src/components/shared/image-upload-field.tsx` (`"use client"` leaf).
- Rules: `ui-design-system.mdc`, `motion-astryx.mdc`, `typescript-react-conventions.mdc`:
  - Semantic tokens only (`bg-card`, `bg-muted`, `border`, `text-muted-foreground`, `text-destructive`).
  - Composes shadcn `Button`, `Label`, `Skeleton` and Lucide icons.
  - Calm admin/portal presentation (no reveal animations).
  - States: empty drop/pick zone, uploading skeleton matching preview frame, preview with Replace & Remove actions, friendly `role="alert"` inline error.
  - Accessibility: labelled `<input type="file">`, `aria-label` on icon buttons, descriptive `alt` on preview, visible focus rings.
  - Client pre-check rejects only `> 15 MB`.
  - Helper text: `"JPG, PNG or WebP. Large photos are optimised automatically (stored at 2 MB max)."`.

---

### Phase 5 — Wire Every Image Upload Section

Create a shared server helper `apps/web/src/lib/media/commit.ts` (`import "server-only"`) used by all five features so ownership, kind, atomic claim, rollback, and cleanup logic lives in one tested place:

- `withCoverUpdate({ kind, mediaId, actor, canOverrideOwner, previousPath }, writeFn)` and `withUploadedMedia({ kind, mediaId, actor, canOverrideOwner }, writeFn)`:
  - `mediaId === undefined` → keep `previousPath` unchanged.
  - `mediaId === null` → clear cover and delete `previousPath` after `writeFn` succeeds.
  - `mediaId` present → rebuild path via `mediaPathOf(kind, mediaId)`, verify `objectMeta` (`kind`, `committed === "false"`, `uploadedBy === actor.uid || canOverrideOwner`), atomically mark `committed: "true"` (`ifMetagenerationMatch`), run `writeFn`, roll back to `committed: "false"` if `writeFn` throws, and delete `previousPath` only after `writeFn` succeeds.

| Step    | Section            | Changes                                                                                                                                                                                                                                                                                                                                                         |
| ------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **5.1** | **Events**         | Add `coverMediaId` to `eventInput` (`packages/schemas/src/event.ts`); commit/delete cover in `events/actions.ts` (including delete on `deleteEventAction`); pass `initialCoverUrl` from admin & teach edit pages to `EventForm`; render `ImageUploadField`.                                                                                                     |
| **5.2** | **News**           | Add `coverMediaId` to `newsInput` (`packages/schemas/src/news.ts`); commit/delete cover in `news/actions.ts`; pass `initialCoverUrl` from edit page to `NewsForm`; render `ImageUploadField`.                                                                                                                                                                   |
| **5.3** | **Projects**       | Add `coverMediaId` to `projectInput` (`packages/schemas/src/project.ts`); commit/delete cover in `projects/actions.ts`; pass `initialCoverUrl` from edit page to `ProjectForm`; render `ImageUploadField`.                                                                                                                                                      |
| **5.4** | **Research areas** | Add `coverMediaId` to `researchAreaInput` (`packages/schemas/src/research-area.ts`), expose `coverUrl` on `ResearchAreaPublic` in `research.repo.ts`; commit/delete cover in `research/actions.ts`; render `ImageUploadField` in `research-admin.tsx`.                                                                                                          |
| **5.5** | **Gallery**        | Update `addPhotoAction` in `gallery/actions.ts` to accept `mediaId` (reading real `width`/`height` from object metadata and committing) **or** legacy `https://` URL fallback; delete stored object on `removePhotoAction` and `deleteAlbumAction`; add multi-file sequential upload UI in `album-editor.tsx` (with per-file progress and link-paste fallback). |

---

### Phase 6 — Orphan Media Cleanup (Cloud Function)

- Rule: `firebase-functions.mdc` (2nd gen, `asia-south1`, idempotent, `writeSystemAudit`, exact export test).
- Add `cleanupOrphanMediaDaily` in `apps/functions/src/scheduled.ts` (`every day 04:30`, `Asia/Dhaka`):
  - Pages through `media/` objects in the default Storage bucket via `firebase-admin/storage`.
  - Deletes objects where `metadata.committed === "false"` and `timeCreated` is older than 24 hours.
  - Writes `writeSystemAudit({ action: "media.cleanup", targetType: "media", targetLabel: "<N> uncommitted uploads", diff: { removed, cutoff } })` when `removed > 0`.
- Export from `apps/functions/src/index.ts` and update `apps/functions/src/index.test.ts`.

---

### Phase 7 — Documentation & ADR

- `apps/web/package.json`: add `"sharp": "^0.34.5"` to `dependencies`.
- `README.md`: list `sharp` in the tech stack table, document Cloud Run / Node VPS hosting (15 MB multipart upload ceiling), uploads & 2 MB compression pipeline, `"media"` rate-limit bucket, and `cleanupOrphanMediaDaily`.
- `docs/adr/0006-server-side-image-pipeline.md`: record the 2 MB cap, single-pass `.raw()` `sharp` pipeline, opaque `mediaId` write boundary + V4 signed read URLs, public demo `/api/media` route, and the middleware bypass + route-handler exception.

---

### Phase 8 — Verification & Definition of Done

1. **Unit tests (Vitest, synthetic images generated via `sharp` at runtime — no committed image fixtures):**
   - `apps/web/src/lib/media/process-image.test.ts`:
     - ~12 MP noisy JPEG (> 5 MB) compresses to `≤ 2 MiB` WebP.
     - EXIF orientation applied and EXIF/GPS metadata stripped.
     - PNG transparency preserved.
     - Small images are never upscaled.
     - GIF, SVG, HEIC, and random bytes rejected.
     - Pixel bomb (`> 60 MP`) rejected.
   - `apps/web/src/lib/domain/proof.test.ts`: PDF > 2 MiB rejected; image up to 15 MiB accepted for compression.
   - `apps/web/src/app/api/uploads/image/route.test.ts`: 401 anonymous, 403 pending, 403 wrong permission per kind, 413 oversize intake, 422 invalid/extra kind (`.strict()`), 429 rate limit, 200 compressed WebP with opaque `mediaId` (no storage path).
   - `apps/web/src/lib/media/commit.test.ts`: rejects foreign `mediaId` (different uploader without edit-any permission) and wrong `kind`; marks committed and cleans up replaced object.
   - `packages/rbac/src/rbac.test.ts`: `/api/uploads` policy checks.
   - `apps/functions/src/index.test.ts`: includes `cleanupOrphanMediaDaily`.
2. **Playwright E2E (`apps/web/e2e/smoke.spec.ts`):**
   - Admin uploads a generated large JPEG as an event cover → preview appears → saves event → cover renders on `/events/<slug>`.
   - Privacy check asserts no `media/`, uid, or token strings appear in visible page text.
3. **Quality gates:**
   - `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test` (plus `pnpm test:e2e`).
   - Manual check in light and dark themes at `360 / 768 / 1280 / 1920 / 2560 px`.
