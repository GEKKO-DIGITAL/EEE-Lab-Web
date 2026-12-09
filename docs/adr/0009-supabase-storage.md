# ADR 0009 — Supabase Storage for binary objects

**Status:** accepted

## Context

Firebase Storage requires a billing account even for modest usage. Structured data already lives in Firestore via the Admin SDK; the only remaining need for an object store is compressed images (covers, gallery) and private registration proofs. Introducing a second _database_ (Supabase Postgres) would add sync and dual-auth complexity with no product benefit.

## Decision

- **Supabase Storage only** (no Supabase Auth, Postgres, Realtime, or browser SDK).
- Keep the existing server pipeline: browser → `POST /api/uploads/image` (or proof route) → `sharp` → `putObject` → opaque `mediaId` → Server Action `claimUploadedMedia` → Firestore path fields (`coverPath`, `photos[].path`, `users.proof.path`).
- Two buckets:
  - `media` (public read): covers and gallery WebPs. Upload with `cacheControl: 31536000` (immutable unique keys).
  - `proofs` (private): registration ID files. Served only through admin APIs via service-role download / signed URLs.
- Server uses the **service_role** key (`lib/supabase/admin.ts`). Storage RLS stays locked down for anon/authenticated clients.
- Firestore stores **paths only**, never permanent public URLs — `resolveUrl` builds Supabase public or signed URLs at read time.
- Claim concurrency uses a **claimToken** write + re-read (Supabase has no GCS `ifMetagenerationMatch`). Memory/demo mode keeps the in-process object map and metageneration guard.
- `cleanupOrphanMediaDaily` lists the Supabase `media` bucket by kind folder and deletes uncommitted objects older than 24 h (re-check before delete).
- Firebase Storage Admin usage is removed. Firebase Auth + Firestore remain unchanged.

## Consequences

- Production and Firestore-mode local runs need `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (plus optional bucket name overrides).
- Free-tier Supabase projects pause after inactivity; a keep-alive ping every ≤ 5 days against the project URL prevents broken image links.
- Egress is capped on free plans; long `cacheControl` and unique object keys reduce repeat downloads.
- Orphan cleanup and web uploads share the same service-role credentials on Cloud Functions and the Next.js server.
