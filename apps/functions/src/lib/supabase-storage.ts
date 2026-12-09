import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type { OrphanMediaItem, OrphanMediaPage } from "./media-cleanup";

let cached: SupabaseClient | null = null;

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`[media] missing required env ${name} for Supabase orphan cleanup`);
  }
  return value;
}

export function supabaseAdmin(): SupabaseClient {
  if (cached) return cached;
  cached = createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cached;
}

export function mediaBucketName(): string {
  return process.env.SUPABASE_MEDIA_BUCKET || "media";
}

function customMeta(raw: Record<string, unknown> | null | undefined): Record<string, string> {
  if (!raw) return {};
  const custom: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (k === "size" || k === "mimetype" || k === "cacheControl" || k === "lastModified") continue;
    if (v !== null && v !== undefined && typeof v !== "object") custom[k] = String(v);
  }
  const nested = raw.metadata;
  if (nested && typeof nested === "object" && !Array.isArray(nested)) {
    for (const [k, v] of Object.entries(nested as Record<string, unknown>)) {
      if (v !== null && v !== undefined && typeof v !== "object") custom[k] = String(v);
    }
  }
  return custom;
}

/** List one page of objects under `{kind}/` in the public media bucket. */
export async function listMediaKindPage(opts: {
  kind: string;
  limit: number;
  cursor?: string;
}): Promise<OrphanMediaPage> {
  const offset = opts.cursor ? Number(opts.cursor) : 0;
  const { data, error } = await supabaseAdmin()
    .storage.from(mediaBucketName())
    .list(opts.kind, {
      limit: opts.limit,
      offset: Number.isFinite(offset) ? offset : 0,
      sortBy: { column: "created_at", order: "asc" },
    });
  if (error) throw error;

  const items: OrphanMediaItem[] = (data ?? [])
    .filter((f) => f.name && !f.name.endsWith("/") && f.id)
    .map((f) => ({
      path: `media/${opts.kind}/${f.name}`,
      createdAt: f.created_at ?? undefined,
      metadata: customMeta((f.metadata ?? {}) as Record<string, unknown>),
    }));

  const nextOffset = (Number.isFinite(offset) ? offset : 0) + (data?.length ?? 0);
  const nextCursor = data && data.length >= opts.limit ? String(nextOffset) : undefined;

  return { items, nextCursor };
}

/**
 * Re-list the object; delete only if it is still `committed === "false"`.
 * Returns `skipped` when a concurrent claim already marked it committed.
 */
export async function deleteUncommittedMedia(
  item: OrphanMediaItem,
): Promise<"deleted" | "skipped"> {
  const match = /^media\/([^/]+)\/(.+)$/.exec(item.path);
  if (!match) return "skipped";
  const [, kind, name] = match;
  if (!kind || !name) return "skipped";

  const { data, error } = await supabaseAdmin()
    .storage.from(mediaBucketName())
    .list(kind, { limit: 100, search: name });
  if (error) throw error;

  const file = data?.find((f) => f.name === name);
  if (!file) return "skipped";
  const meta = customMeta((file.metadata ?? {}) as Record<string, unknown>);
  if (meta.committed !== "false") return "skipped";

  const { error: removeError } = await supabaseAdmin()
    .storage.from(mediaBucketName())
    .remove([`${kind}/${name}`]);
  if (removeError) {
    if (/not found|Object not found/i.test(removeError.message)) return "skipped";
    throw removeError;
  }
  return "deleted";
}
