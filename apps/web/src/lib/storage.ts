import "server-only";

import { env } from "@/env";
import { AppError } from "@/lib/errors/app-error";

const SIGNED_READ_TTL_MS = 55 * 60 * 1000;
const PRIVATE_READ_TTL_MS = 5 * 60 * 1000;

const cache = new Map<string, { url: string; exp: number }>();

/**
 * Resolve a stored object path to a URL the browser may load.
 * - Fixture paths that are already URLs pass through.
 * - Real paths become V4 signed URLs (cached in-process for ~55 min).
 * Storage rules deny all direct reads, so this is the only way out.
 */
export async function resolveUrl(path: string | null | undefined, opts: { private?: boolean } = {}): Promise<string | null> {
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path;
  if (env.DATA_SOURCE === "memory") return null;

  const ttl = opts.private ? PRIVATE_READ_TTL_MS : SIGNED_READ_TTL_MS;
  const hit = cache.get(path);
  if (hit && hit.exp > Date.now() + 60_000) return hit.url;

  const { adminStorage } = await import("@/lib/firebase/admin");
  const [url] = await adminStorage
    .bucket()
    .file(path)
    .getSignedUrl({ action: "read", version: "v4", expires: Date.now() + ttl });
  if (!opts.private) cache.set(path, { url, exp: Date.now() + ttl });
  return url;
}

export async function resolveMany(paths: Array<string | null | undefined>) {
  return Promise.all(paths.map((p) => resolveUrl(p)));
}

export const UPLOAD_RULES = {
  photo: { maxBytes: 5 * 1024 * 1024, types: ["image/jpeg", "image/png", "image/webp"] },
  cover: { maxBytes: 8 * 1024 * 1024, types: ["image/jpeg", "image/png", "image/webp"] },
  pdf: { maxBytes: 20 * 1024 * 1024, types: ["application/pdf"] },
} as const;
export type UploadKind = keyof typeof UPLOAD_RULES;

/** Server-issued, short-lived PUT URL with content-type and size enforced. */
export async function createUploadUrl(kind: UploadKind, path: string, contentType: string, size: number) {
  const rule = UPLOAD_RULES[kind];
  if (!(rule.types as readonly string[]).includes(contentType)) {
    throw new AppError("validation", "Unsupported file type", { fieldErrors: { file: "Unsupported file type" } });
  }
  if (size > rule.maxBytes) throw new AppError("too-large");
  if (env.DATA_SOURCE === "memory") {
    // No real bucket in memory mode; the UI shows a friendly notice.
    throw new AppError("unavailable", "Uploads are disabled in demo mode");
  }
  const { adminStorage } = await import("@/lib/firebase/admin");
  const [url] = await adminStorage
    .bucket()
    .file(path)
    .getSignedUrl({
      action: "write",
      version: "v4",
      expires: Date.now() + 10 * 60 * 1000,
      contentType,
      extensionHeaders: { "x-goog-content-length-range": `0,${rule.maxBytes}` },
    });
  return url;
}

// ---- Registration proofs: private, written and read only through the server ----

declare global {
  var __eeeProofs: Map<string, { bytes: Uint8Array; contentType: string }> | undefined;
}

/** Store a proof file. Memory mode keeps it in-process so demos and e2e behave like production. */
export async function putProof(path: string, bytes: Uint8Array, contentType: string) {
  if (env.DATA_SOURCE === "memory") {
    (globalThis.__eeeProofs ??= new Map()).set(path, { bytes, contentType });
    return;
  }
  const { adminStorage } = await import("@/lib/firebase/admin");
  await adminStorage.bucket().file(path).save(Buffer.from(bytes), { contentType, resumable: false });
}

export async function readProof(path: string) {
  if (env.DATA_SOURCE === "memory") return globalThis.__eeeProofs?.get(path) ?? null;
  const { adminStorage } = await import("@/lib/firebase/admin");
  const file = adminStorage.bucket().file(path);
  const [exists] = await file.exists();
  if (!exists) return null;
  const [[bytes], [meta]] = await Promise.all([file.download(), file.getMetadata()]);
  return { bytes: new Uint8Array(bytes), contentType: String(meta.contentType ?? "application/octet-stream") };
}

export async function deleteProof(path: string) {
  if (env.DATA_SOURCE === "memory") {
    globalThis.__eeeProofs?.delete(path);
    return;
  }
  const { adminStorage } = await import("@/lib/firebase/admin");
  await adminStorage.bucket().file(path).delete({ ignoreNotFound: true });
}