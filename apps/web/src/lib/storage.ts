import "server-only";

import { MEDIA_KINDS, mediaIdSchema, type MediaKind } from "@eee/schemas";

import { env } from "@/env";
import { AppError } from "@/lib/errors/app-error";

/** One-year browser/CDN cache for immutable public media (unique object keys). */
const PUBLIC_CACHE_CONTROL = "31536000";

const SIGNED_READ_TTL_SEC = 55 * 60;
const PRIVATE_READ_TTL_SEC = 5 * 60;
const MAX_URL_CACHE_ENTRIES = 2000;
const MAX_MEMORY_OBJECTS = 100;
const MAX_MEMORY_BYTES = 100 * 1024 * 1024;

const urlCache = new Map<string, { url: string; exp: number }>();

function pruneUrlCache(now: number) {
  if (urlCache.size < MAX_URL_CACHE_ENTRIES) return;
  for (const [k, v] of urlCache) {
    if (v.exp <= now) urlCache.delete(k);
  }
  while (urlCache.size >= MAX_URL_CACHE_ENTRIES) {
    const oldest = urlCache.keys().next().value;
    if (!oldest) break;
    urlCache.delete(oldest);
  }
}

function isEvictableMemoryObject(path: string, entry: MemoryObject): boolean {
  return path.startsWith("media/") && entry.metadata.committed === "false";
}

function setMemoryObject(path: string, entry: MemoryObject) {
  const store = memoryStore();
  // Refresh insertion order so eviction drops the oldest uncommitted media/ objects first.
  store.delete(path);
  store.set(path, entry);
  let totalBytes = 0;
  for (const v of store.values()) totalBytes += v.bytes.byteLength;

  while (store.size > MAX_MEMORY_OBJECTS || (totalBytes > MAX_MEMORY_BYTES && store.size > 1)) {
    let victimKey: string | null = null;
    for (const [k, v] of store) {
      if (k !== path && isEvictableMemoryObject(k, v)) {
        victimKey = k;
        break;
      }
    }
    // Never evict committed covers or pending registration proofs.
    if (!victimKey) break;
    const evicted = store.get(victimKey);
    store.delete(victimKey);
    if (evicted) totalBytes -= evicted.bytes.byteLength;
  }
}

export type ObjectMeta = {
  contentType: string;
  size: number;
  metadata: Record<string, string>;
  metageneration?: string;
};

type MemoryObject = {
  bytes: Uint8Array;
  contentType: string;
  metadata: Record<string, string>;
  metageneration: number;
};

declare global {
  var __eeeObjects: Map<string, MemoryObject> | undefined;
}

function memoryStore() {
  return (globalThis.__eeeObjects ??= new Map());
}

/** Build a canonical server-only storage path for an uploaded media item. */
export function mediaPathOf(kind: MediaKind, id: string): string {
  return `media/${kind}/${id}.webp`;
}

/** Build a canonical server-only storage path for an uploaded profile CV PDF. */
export function cvPathOf(id: string): string {
  return `media/person-cv/${id}.pdf`;
}

/** Parse a `media/person-cv/<id>.pdf` storage path, or return null if it isn't one. */
export function parseCvPath(path: string): { id: string } | null {
  const m = /^media\/person-cv\/([A-Za-z0-9_-]+)\.pdf$/.exec(path);
  if (!m) return null;
  const [, rawId] = m;
  if (!rawId || !mediaIdSchema.safeParse(rawId).success) return null;
  return { id: rawId };
}

/** Parse a `media/<kind>/<id>.webp` storage path, or return null if it isn't one. */
export function parseMediaPath(path: string): { kind: MediaKind; id: string } | null {
  const m = /^media\/([a-z-]+)\/([A-Za-z0-9_-]+)\.webp$/.exec(path);
  if (!m) return null;
  const [, rawKind, rawId] = m;
  if (!rawKind || !rawId) return null;
  if (!(MEDIA_KINDS as readonly string[]).includes(rawKind)) return null;
  if (!mediaIdSchema.safeParse(rawId).success) return null;
  return { kind: rawKind as MediaKind, id: rawId };
}

function isProofPath(path: string): boolean {
  return path.startsWith("registration-proofs/");
}

/**
 * Map a logical app path to a Supabase bucket + object key.
 * - `media/<kind>/<id>.webp` → public media bucket, key `<kind>/<id>.webp`
 * - `registration-proofs/...` → private proofs bucket, key unchanged under that prefix
 */
export function resolveBucketKey(path: string): { bucket: "media" | "proofs"; key: string } {
  if (path.startsWith("media/")) {
    return { bucket: "media", key: path.slice("media/".length) };
  }
  if (isProofPath(path)) {
    return { bucket: "proofs", key: path };
  }
  throw new AppError("internal", `Unsupported storage path: ${path}`, {
    userMessage: "File uploads are currently unavailable. Please contact the administrator.",
  });
}

async function supabaseBucketName(which: "media" | "proofs"): Promise<string> {
  const { mediaBucket, proofsBucket } = await import("@/lib/supabase/admin");
  return which === "media" ? mediaBucket() : proofsBucket();
}

function stringifyMeta(metadata: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(metadata)) out[k] = String(v);
  return out;
}

function customMetaFromList(
  raw: Record<string, unknown> | null | undefined,
): Record<string, string> {
  if (!raw) return {};
  const custom: Record<string, string> = {};
  // Supabase stores upload `metadata` under user-defined keys; size/mimetype are also present.
  for (const [k, v] of Object.entries(raw)) {
    if (k === "size" || k === "mimetype" || k === "cacheControl" || k === "lastModified") continue;
    if (v !== null && v !== undefined && typeof v !== "object") custom[k] = String(v);
  }
  // Nested user metadata (some API versions).
  const nested = raw.metadata;
  if (nested && typeof nested === "object" && !Array.isArray(nested)) {
    for (const [k, v] of Object.entries(nested as Record<string, unknown>)) {
      if (v !== null && v !== undefined && typeof v !== "object") custom[k] = String(v);
    }
  }
  return custom;
}

/**
 * Resolve a stored object path to a URL the browser may load.
 * - Fixture paths that are already URLs pass through.
 * - In memory mode, uploaded `media/` paths resolve to `/api/media/<kind>/<id>`.
 * - In Firestore mode, public media becomes a long-cache Supabase public URL;
 *   private proof paths get a short-lived signed URL (admin/review only).
 */
export async function resolveUrl(
  path: string | null | undefined,
  opts: { private?: boolean } = {},
): Promise<string | null> {
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path;
  if (env.DATA_SOURCE === "memory") {
    const parsed = parseMediaPath(path);
    if (parsed) return `/api/media/${parsed.kind}/${parsed.id}`;
    const cv = parseCvPath(path);
    return cv ? `/api/media/person-cv/${cv.id}` : null;
  }

  // Local development against a real database without Supabase credentials: render pages
  // with placeholders instead of crashing. Production still fails loudly (misconfiguration).
  if (env.NODE_ENV !== "production" && (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY)) {
    return null;
  }

  if (isProofPath(path) || opts.private) {
    const ttlSec = opts.private || isProofPath(path) ? PRIVATE_READ_TTL_SEC : SIGNED_READ_TTL_SEC;
    const cacheTtlMs = ttlSec * 1000;
    if (!opts.private && !isProofPath(path)) {
      const hit = urlCache.get(path);
      if (hit && hit.exp > Date.now() + 60_000) return hit.url;
    }
    const { adminSupabase } = await import("@/lib/supabase/admin");
    const { bucket, key } = resolveBucketKey(path);
    const bucketName = await supabaseBucketName(bucket);
    const { data, error } = await adminSupabase()
      .storage.from(bucketName)
      .createSignedUrl(key, ttlSec);
    if (error || !data?.signedUrl) {
      console.error("[storage] signed URL failed", path, error?.message);
      return null;
    }
    if (!opts.private && !isProofPath(path)) {
      pruneUrlCache(Date.now());
      urlCache.set(path, { url: data.signedUrl, exp: Date.now() + cacheTtlMs });
    }
    return data.signedUrl;
  }

  // Public media: stable public URL (object keys are unique → safe long cache).
  const hit = urlCache.get(path);
  if (hit && hit.exp > Date.now() + 60_000) return hit.url;
  const { publicMediaUrl } = await import("@/lib/supabase/admin");
  const { key } = resolveBucketKey(path);
  const url = publicMediaUrl(key);
  pruneUrlCache(Date.now());
  urlCache.set(path, { url, exp: Date.now() + 24 * 60 * 60 * 1000 });
  return url;
}

export async function resolveMany(paths: Array<string | null | undefined>) {
  return Promise.all(paths.map((p) => resolveUrl(p)));
}

function storageUnavailable(err: unknown): never {
  console.error("[storage] Supabase operation failed", err);
  throw new AppError("internal", "Storage operation failed", {
    userMessage: "File uploads are currently unavailable. Please contact the administrator.",
    cause: err,
  });
}

/** Store an object through Supabase Storage (or in-process memory map in demo mode). */
export async function putObject(
  path: string,
  bytes: Uint8Array,
  contentType: string,
  metadata: Record<string, string> = {},
) {
  if (env.DATA_SOURCE === "memory") {
    setMemoryObject(path, {
      bytes,
      contentType,
      metadata: { ...metadata },
      metageneration: 1,
    });
    return;
  }

  const { adminSupabase } = await import("@/lib/supabase/admin");
  const { bucket, key } = resolveBucketKey(path);
  const bucketName = await supabaseBucketName(bucket);
  const { error } = await adminSupabase()
    .storage.from(bucketName)
    .upload(key, Buffer.from(bytes), {
      contentType,
      cacheControl: PUBLIC_CACHE_CONTROL,
      upsert: false,
      metadata: stringifyMeta(metadata),
    });
  if (error) {
    if (/not found|Bucket not found/i.test(error.message)) {
      console.error(
        `[storage] bucket "${bucketName}" does not exist. Create the Supabase Storage buckets or check SUPABASE_*_BUCKET.`,
      );
      throw new AppError("internal", "Storage bucket not found", {
        userMessage: "File uploads are currently unavailable. Please contact the administrator.",
        cause: error,
      });
    }
    storageUnavailable(error);
  }
}

export async function readObject(
  path: string,
): Promise<{ bytes: Uint8Array; contentType: string } | null> {
  if (env.DATA_SOURCE === "memory") {
    const item = memoryStore().get(path);
    return item ? { bytes: item.bytes, contentType: item.contentType } : null;
  }

  const { adminSupabase } = await import("@/lib/supabase/admin");
  const { bucket, key } = resolveBucketKey(path);
  const bucketName = await supabaseBucketName(bucket);
  const { data, error } = await adminSupabase().storage.from(bucketName).download(key);
  if (error) {
    if (/not found|Object not found/i.test(error.message)) return null;
    storageUnavailable(error);
  }
  if (!data) return null;
  const buf = new Uint8Array(await data.arrayBuffer());
  return { bytes: buf, contentType: data.type || "application/octet-stream" };
}

type StorageObjectInfo = {
  contentType: string;
  size: number;
  metadata: Record<string, string>;
  updatedAt?: string;
};

async function listObjectEntry(bucketName: string, key: string): Promise<StorageObjectInfo | null> {
  const { adminSupabase } = await import("@/lib/supabase/admin");
  const bucket = adminSupabase().storage.from(bucketName);
  const slash = key.lastIndexOf("/");
  const folder = slash >= 0 ? key.slice(0, slash) : "";
  const name = slash >= 0 ? key.slice(slash + 1) : key;

  // Prefer exact `info` — list+search often omits custom upload metadata (kind/committed/uploadedBy).
  const infoFn = (bucket as { info?: (path: string) => Promise<{ data: unknown; error: unknown }> })
    .info;
  if (typeof infoFn === "function") {
    const { data, error } = await infoFn.call(bucket, key);
    const errMsg =
      error && typeof error === "object" && "message" in error
        ? String((error as { message: unknown }).message)
        : "";
    if (!error && data && typeof data === "object") {
      const info = data as {
        metadata?: Record<string, unknown> | null;
        contentType?: string | null;
        size?: number | null;
        lastModified?: string | null;
        updatedAt?: string | null;
      };
      const rawMeta = (info.metadata ?? {}) as Record<string, unknown>;
      return {
        contentType: String(info.contentType ?? rawMeta.mimetype ?? "application/octet-stream"),
        size: Number(info.size ?? rawMeta.size ?? 0),
        metadata: customMetaFromList(rawMeta),
        updatedAt: info.updatedAt ?? info.lastModified ?? undefined,
      };
    }
    if (errMsg && !/not found|Object not found/i.test(errMsg)) {
      console.warn("[storage] object info failed, falling back to list", key, errMsg);
    }
  }

  const { data, error } = await bucket.list(folder, { limit: 100, search: name });
  if (error) storageUnavailable(error);
  const file = data?.find((f) => f.name === name);
  if (!file) return null;
  const rawMeta = (file.metadata ?? {}) as Record<string, unknown>;
  return {
    contentType: String(rawMeta.mimetype ?? "application/octet-stream"),
    size: Number(rawMeta.size ?? 0),
    metadata: customMetaFromList(rawMeta),
    updatedAt: file.updated_at ?? file.created_at ?? undefined,
  };
}

/** Fill kind from the logical path when Storage returns the object without custom metadata. */
export function enrichMediaMeta(
  path: string,
  metadata: Record<string, string>,
): Record<string, string> {
  const parsed = parseMediaPath(path);
  const isCv = Boolean(parseCvPath(path));
  const out = { ...metadata };
  if (parsed && !out.kind) out.kind = parsed.kind;
  else if (isCv && !out.kind) out.kind = "person-cv";
  // Fresh uploads sometimes omit `committed` on list/info; treat as still claimable.
  if ((parsed || isCv) && out.committed === undefined) out.committed = "false";
  return out;
}

export async function objectMeta(path: string): Promise<ObjectMeta | null> {
  if (env.DATA_SOURCE === "memory") {
    const item = memoryStore().get(path);
    if (!item) return null;
    return {
      contentType: item.contentType,
      size: item.bytes.length,
      metadata: { ...item.metadata },
      metageneration: String(item.metageneration),
    };
  }

  const { bucket, key } = resolveBucketKey(path);
  const bucketName = await supabaseBucketName(bucket);
  const entry = await listObjectEntry(bucketName, key);
  if (!entry) {
    // List can lag right after upload; existence via download confirms the object.
    const file = await readObject(path);
    if (!file) return null;
    return {
      contentType: file.contentType,
      size: file.bytes.byteLength,
      metadata: enrichMediaMeta(path, {}),
      metageneration: undefined,
    };
  }
  return {
    contentType: entry.contentType,
    size: entry.size,
    metadata: enrichMediaMeta(path, entry.metadata),
    // Supabase has no GCS metageneration; use updated_at as a weak concurrency hint.
    metageneration: entry.updatedAt,
  };
}

/**
 * Patch custom object metadata. When `ifMetagenerationMatch` is provided, the
 * update is atomic in memory mode; on Supabase we re-upload with upsert and the
 * caller should verify a claimToken after write (see claimUploadedMedia).
 */
export async function setObjectMeta(
  path: string,
  patch: Record<string, string>,
  opts: { ifMetagenerationMatch?: string; baseMetadata?: Record<string, string> } = {},
): Promise<boolean> {
  if (env.DATA_SOURCE === "memory") {
    const item = memoryStore().get(path);
    if (!item) return false;
    if (
      opts.ifMetagenerationMatch !== undefined &&
      String(item.metageneration) !== opts.ifMetagenerationMatch
    ) {
      return false;
    }
    item.metadata = { ...item.metadata, ...patch };
    item.metageneration += 1;
    return true;
  }

  const existing = opts.baseMetadata
    ? { metadata: opts.baseMetadata, metageneration: opts.ifMetagenerationMatch }
    : await objectMeta(path);
  if (!existing) return false;
  if (
    opts.ifMetagenerationMatch !== undefined &&
    existing.metageneration !== undefined &&
    existing.metageneration !== opts.ifMetagenerationMatch
  ) {
    return false;
  }

  const current = await readObject(path);
  if (!current) return false;

  const { adminSupabase } = await import("@/lib/supabase/admin");
  const { bucket, key } = resolveBucketKey(path);
  const bucketName = await supabaseBucketName(bucket);
  const nextMeta = stringifyMeta({ ...existing.metadata, ...patch });
  const { error } = await adminSupabase()
    .storage.from(bucketName)
    .upload(key, Buffer.from(current.bytes), {
      contentType: current.contentType,
      cacheControl: PUBLIC_CACHE_CONTROL,
      upsert: true,
      metadata: nextMeta,
    });
  if (error) {
    if (/not found|Object not found/i.test(error.message)) return false;
    storageUnavailable(error);
  }
  return true;
}

export async function deleteObject(path: string) {
  urlCache.delete(path);
  if (env.DATA_SOURCE === "memory") {
    memoryStore().delete(path);
    return;
  }
  const { adminSupabase } = await import("@/lib/supabase/admin");
  const { bucket, key } = resolveBucketKey(path);
  const bucketName = await supabaseBucketName(bucket);
  const { error } = await adminSupabase().storage.from(bucketName).remove([key]);
  if (error && !/not found|Object not found/i.test(error.message)) {
    storageUnavailable(error);
  }
}

// ---- Registration proofs: thin wrappers around generic object storage ----

export async function putProof(path: string, bytes: Uint8Array, contentType: string) {
  await putObject(path, bytes, contentType);
}

export async function readProof(path: string) {
  return readObject(path);
}

export async function deleteProof(path: string) {
  await deleteObject(path);
}
