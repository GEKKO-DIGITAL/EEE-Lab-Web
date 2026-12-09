# ADR 0006 — Server-side image compression pipeline & 2 MB storage cap

**Status:** accepted

## Context

To keep Firebase Storage predictable and bounded over a 7–10 year horizon (SRS §2.1), every stored photo and registration proof must be **2 MB (`2 * 1024 * 1024` bytes) or smaller**. At the same time, students, teachers and admins commonly upload 10–48 MP smartphone photos (5–12 MB originals). Asking users to manually resize images creates friction, and client-side-only compression cannot be trusted as an enforcement boundary.

Additionally, Next.js Server Actions enforce `bodySizeLimit: "2mb"`, so a 10 MP original cannot be sent directly to a Server Action.

## Decision

- **Server-side compression with `sharp` (`apps/web/src/lib/media/process-image.ts`):**
  - Magic bytes are sniffed on the server (`image/jpeg`, `image/png`, `image/webp`); browser MIME types are ignored. Unsupported types (GIF, HEIC, SVG, TIFF) and pixel bombs (`> 60 MP`) are rejected.
  - Every image is decoded once to a raw pixel buffer (`.rotate()` + `.resize()` + `.raw()`), stripped of all EXIF/GPS metadata, resized within per-kind bounds (1920 px covers, 2560 px gallery, 2000 px registration proofs; never upscaled), and encoded directly from raw pixels to WebP along a quality and downscale ladder until `bytes.length <= 2 MiB` (avoiding double lossy compression on JPEG inputs).
  - PDF registration proofs cannot be lossily re-encoded and are hard-capped at `2 MiB`.
- **Route handler exception (`POST /api/uploads/image`):**
  - Raw multipart uploads (up to a `15 MiB` intake ceiling) use a dedicated Node.js route handler rather than a Server Action so originals above 2 MB can reach the server for compression. This is an explicit, narrow exception to the "mutations go through Server Actions" convention.
  - Both multipart upload endpoints (`/api/uploads/image` and `/api/registration/proof`) are intentionally excluded from the `middleware.ts` matcher so Next.js does not invoke `cloneBodyStream()` (which buffers entire request bodies in RAM prior to route execution). Because middleware is bypassed for these two paths, both handlers enforce live DB authentication (`getCurrentUser()`), strict same-origin CSRF validation (`assertSameOrigin` requiring `Origin`, same-origin `Referer`, or `Sec-Fetch-Site: same-origin`), streaming byte limits (`readBoundedFormData`), and rate limiting directly. `/api/uploads/image` also invokes `decideRoute()` against the `@eee/rbac` `/api/uploads` route policy plus per-kind permission checks (`upload: 20 / 10 m` for covers; `media: 60 / 10 m` for admin gallery batches).
  - `processImage` runs through a 2-slot concurrency semaphore (`sharp.concurrency(2)`, `sharp.cache(false)`, `pages: 1`) so parallel large uploads queue cleanly instead of spiking VPS RAM.
  - Entity persistence (attaching a cover or gallery photo to a document) still runs through standard `safeAction`-wrapped Server Actions via `withCoverUpdate` / `withUploadedMedia`: each upload is claimed (`committed: "true"` via a claimToken write + re-read; memory mode still uses metageneration), rolled back to `committed: "false"` if the DB write throws (keeping retries working and orphan cleanup effective), and replaced covers are deleted only after the DB write succeeds.
  - **Opaque `mediaId` write boundary:**
  - Clients never submit or store raw storage paths (`media/<kind>/<id>.webp`). The upload route mints a 128-bit `base64url` `mediaId` and returns `{ mediaId, previewUrl, width, height, bytes }`. Server Actions rebuild the canonical path from `(kind, mediaId)` and verify `objectMeta` (`kind`, `committed === "false"`, `uploadedBy`) before claiming.
  - In Firestore mode, object bytes live in **Supabase Storage** (ADR 0009): public media URLs are stable public bucket URLs; private previews/proofs use short-lived signed URLs. Firebase Storage is not used.
- **Demo/memory preview route (`GET /api/media/[kind]/[id]`):**
  - Active only when `DATA_SOURCE=memory` (returns `404` in Firestore mode, where Supabase public/signed URLs serve images). Intentionally public so cover images render on public pages; never serves `registration-proofs/`. In-memory storage eviction drops only uncommitted `media/` objects so saved covers and pending ID proofs are never evicted.
- **Orphan cleanup (`cleanupOrphanMediaDaily`):**
  - Uncommitted uploads older than 24 hours are purged daily by a 2nd-gen Cloud Function with a `writeSystemAudit` entry.

## Consequences

- Every stored image is guaranteed `<= 2 MiB` WebP with no leaked EXIF/GPS data, regardless of what the client sends.
- CPU and memory are spent briefly per upload on the web server (`sharp.cache(false)` keeps RSS flat). Hosting must allow multipart request bodies up to `15 MiB` (VPS / Cloud Run).
- Abandoned uploads are bounded to at most 24 hours before scheduled cleanup.
