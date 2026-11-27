"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";

import type { SearchDocType } from "@eee/search";
import type { SearchHit } from "@eee/schemas";

import type { ActionResult } from "@/lib/errors/action-result";
import { keys } from "@/lib/query/keys";

export type Hit = SearchHit & { id: string };

async function fetchSearch(q: string, type: SearchDocType | null, limit: number): Promise<Hit[]> {
  const sp = new URLSearchParams({ q, limit: String(limit) });
  if (type) sp.set("type", type);
  const res = await fetch(`/api/search?${sp}`, { credentials: "same-origin" });
  const json = (await res.json()) as ActionResult<Hit[]>;
  if (!json.ok) throw new Error(json.error.description);
  return json.data;
}

/** Debounced-by-caller search hook; `q` under 2 chars short-circuits to an empty result. */
export function useSearch(q: string, type: SearchDocType | null = null, limit = 20) {
  const enabled = q.trim().length >= 2;
  return useQuery({
    queryKey: keys.search(q.trim(), type ?? "all"),
    queryFn: () => fetchSearch(q.trim(), type, limit),
    enabled,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });
}
