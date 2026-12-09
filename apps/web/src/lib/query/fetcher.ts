import type { Page } from "@eee/schemas";

import type { ActionResult } from "@/lib/errors/action-result";

export class FetchError extends Error {
  constructor(
    public readonly status: number,
    public readonly title: string,
    public readonly description: string,
  ) {
    super(title);
  }
}

/** Browser fetch for our JSON API. Rejects with a user-facing FetchError. */
export async function apiGet<T>(
  path: string,
  params?: Record<string, string | number | boolean | null | undefined>,
): Promise<T> {
  const url = new URL(
    path,
    typeof window === "undefined" ? "http://localhost" : window.location.origin,
  );
  for (const [k, v] of Object.entries(params ?? {})) {
    if (v !== undefined && v !== null && v !== "" && v !== false)
      url.searchParams.set(k, String(v));
  }
  const res = await fetch(url.toString(), { headers: { accept: "application/json" } });
  const body = (await res.json().catch(() => null)) as ActionResult<T> | null;
  if (!body || !body.ok) {
    const err = body && !body.ok ? body.error : null;
    throw new FetchError(
      res.status,
      err?.title ?? "Something went wrong",
      err?.description ?? "Please try again.",
    );
  }
  return body.data;
}

export type ListParams = Record<string, string | number | boolean | null | undefined>;

export function fetchPage<T>(path: string, params: ListParams, cursor: string | null) {
  return apiGet<Page<T>>(path, { ...params, cursor });
}
