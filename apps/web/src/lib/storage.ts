import "server-only";

import { MEDIA_KINDS, mediaIdSchema, type MediaKind } from "@eee/schemas";

import { env } from "@/env";
import { AppError } from "@/lib/errors/app-error";

const SIGNED_READ_TTL_MS = 55 * 60 * 1000;
const PRIVATE_READ_TTL_MS = 5 * 60 * 1000;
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

/**
 * Resolve a stored object path to a URL the browser may load.
 * - Fixture paths that are already URLs pass through.
 * - In memory mode, uploaded `media/` paths resolve to `/api/media/<kind>/<id>`.
 * - In Firestore mode, paths become V4 signed URLs (cached in-process for ~55 min).
 * Storage rules deny all direct reads, so this is the only way out.
 */
export async function resolveUrl(
  path: string | null | undefined,
  opts: { private?: boolean } = {},
): Promise<string | null> {
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path;
  if (env.DATA_SOURCE === "memory") {
    const parsed = parseMediaPath(path);
    return parsed ? `/api/media/${parsed.kind}/${parsed.id}` : null;
  }

  const ttl = opts.private ? PRIVATE_READ_TTL_MS : SIGNED_READ_TTL_MS;
  const hit = urlCache.get(path);
  if (hit && hit.exp > Date.now() + 60_000) return hit.url;

  const { adminStorage } = await import("@/lib/firebase/admin");
  const [url] = await adminStorage
    .bucket()
    .file(path)
    .getSignedUrl({ action: "read", version: "v4", expires: Date.now() + ttl });
  if (!opts.private) {
    pruneUrlCache(Date.now());
    urlCache.set(path, { url, exp: Date.now() + ttl });
  }
  return url;
}

export async function resolveMany(paths: Array<string | null | undefined>) {
  return Promise.all(paths.map((p) => resolveUrl(p)));
}

/** Store an object through the Admin SDK (or in-process memory map in demo mode). */
export async function putObject(
  path: string,
  bytes: Uint8Array,
  contentType: string,
  metadata: Record<string, string> = {},
) {
  if (env.DATA_SOURCE === "memory") {
    setMemoryObject(path, { bytes, contentType, metadata: { ...metadata }, metageneration: 1 });
    return;
  }
  const { adminStorage } = await import("@/lib/firebase/admin");
  const bucket = adminStorage.bucket();
  try {
    await bucket.file(path).save(Buffer.from(bytes), {
      contentType,
      resumable: false,
      metadata: { metadata },
    });
  } catch (err) {
    const code = typeof err === "object" && err !== null ? (err as { code?: unknown }).code : null;
    if (code === 404) {
      console.error(
        `[storage] bucket "${bucket.name}" does not exist. Enable Firebase Storage in Firebase Console or check FIREBASE_STORAGE_BUCKET.`,
      );
      throw new AppError("internal", "Storage bucket not found", {
        userMessage: "File uploads are currently unavailable. Please contact the administrator.",
        cause: err,
      });
    }
    throw err;
  }
}

export async function readObject(
  path: string,
): Promise<{ bytes: Uint8Array; contentType: string } | null> {
  if (env.DATA_SOURCE === "memory") {
    const item = memoryStore().get(path);
    return item ? { bytes: item.bytes, contentType: item.contentType } : null;
  }
  const { adminStorage } = await import("@/lib/firebase/admin");
  const file = adminStorage.bucket().file(path);
  const [exists] = await file.exists();
  if (!exists) return null;
  const [[bytes], [meta]] = await Promise.all([file.download(), file.getMetadata()]);
  return {
    bytes: new Uint8Array(bytes),
    contentType: String(meta.contentType ?? "application/octet-stream"),
  };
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
  const { adminStorage } = await import("@/lib/firebase/admin");
  const file = adminStorage.bucket().file(path);
  let meta: {
    contentType?: string;
    size?: string | number;
    metadata?: Record<string, string | number | boolean | null>;
    metageneration?: string | number;
  };
  try {
    const [raw] = await file.getMetadata();
    meta = raw;
  } catch (err) {
    if (typeof err === "object" && err !== null && (err as { code?: unknown }).code === 404) {
      return null;
    }
    throw err;
  }
  const custom: Record<string, string> = {};
  if (meta.metadata) {
    for (const [k, v] of Object.entries(meta.metadata)) {
      if (v !== null && v !== undefined) custom[k] = String(v);
    }
  }
  return {
    contentType: String(meta.contentType ?? "application/octet-stream"),
    size: Number(meta.size ?? 0),
    metadata: custom,
    metageneration: meta.metageneration !== undefined ? String(meta.metageneration) : undefined,
  };
}

/**
 * Patch custom object metadata. When `ifMetagenerationMatch` is provided, the
 * update is atomic: returns `false` on a concurrent modification (412) or missing object.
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
  const { adminStorage } = await import("@/lib/firebase/admin");
  const file = adminStorage.bucket().file(path);
  let base = opts.baseMetadata;
  let metageneration = opts.ifMetagenerationMatch;
  if (!base) {
    const existing = await objectMeta(path);
    if (!existing) return false;
    base = existing.metadata;
    metageneration = metageneration ?? existing.metageneration;
  }
  try {
    await file.setMetadata(
      { metadata: { ...base, ...patch } },
      metageneration !== undefined ? { ifMetagenerationMatch: Number(metageneration) } : undefined,
    );
    return true;
  } catch (err) {
    const code = typeof err === "object" && err !== null ? (err as { code?: unknown }).code : null;
    if (code === 404 || code === 412) return false;
    throw err;
  }
}

export async function deleteObject(path: string) {
  urlCache.delete(path);
  if (env.DATA_SOURCE === "memory") {
    memoryStore().delete(path);
    return;
  }
  const { adminStorage } = await import("@/lib/firebase/admin");
  await adminStorage.bucket().file(path).delete({ ignoreNotFound: true });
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
