import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { env } from "@/env";
import { AppError } from "@/lib/errors/app-error";

declare global {
  var __eeeSupabaseAdmin: SupabaseClient | undefined;
}

/**
 * Server-only Supabase client (service role). Used exclusively for Storage —
 * never Auth, Postgres, or Realtime. Bypasses Storage RLS.
 */
export function adminSupabase(): SupabaseClient {
  if (globalThis.__eeeSupabaseAdmin) return globalThis.__eeeSupabaseAdmin;

  const url = env.SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new AppError("internal", "Supabase Storage is not configured", {
      userMessage: "File uploads are currently unavailable. Please contact the administrator.",
    });
  }

  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  globalThis.__eeeSupabaseAdmin = client;
  return client;
}

export function mediaBucket(): string {
  return env.SUPABASE_MEDIA_BUCKET;
}

export function proofsBucket(): string {
  return env.SUPABASE_PROOFS_BUCKET;
}

/** Public CDN URL for an object in the public media bucket. */
export function publicMediaUrl(objectKey: string): string {
  const base = env.SUPABASE_URL?.replace(/\/$/, "");
  if (!base) {
    throw new AppError("internal", "Supabase Storage is not configured", {
      userMessage: "File uploads are currently unavailable. Please contact the administrator.",
    });
  }
  return `${base}/storage/v1/object/public/${mediaBucket()}/${objectKey}`;
}
