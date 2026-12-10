"use client";

import { useCallback, useEffect, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";

import { DEFAULT_PAGE_SIZE, type Page } from "@eee/schemas";

import { advancePager, freshPager, pagerFor, rangeLabel, retreatPager } from "@/lib/pager";
import { fetchPage, type ListParams } from "@/lib/query/fetcher";

/**
 * Cursor pagination presented as "page N": previous / next plus a page size.
 *
 * - Only ever fetches one page of `pageSize` rows (cursor based, no offsets).
 * - Remembers the cursor of each visited page so Previous is instant.
 * - Prefetches the next page so Next feels immediate.
 * - Changing filters or the page size starts again from the first page.
 * - `initialPage` (server-rendered, `DEFAULT_PAGE_SIZE` rows) seeds the first page
 *   only when `pristine`.
 */
export function usePager<T>(opts: {
  queryKey: QueryKey;
  path: string;
  /** Filters only; `limit` and `cursor` are added here. */
  params: ListParams;
  pageSize: number;
  initialPage?: Page<T>;
  pristine?: boolean;
  enabled?: boolean;
  /** Prefetch the next cursor page in the background (off for admin tables to cut DB reads in half). */
  prefetchNext?: boolean;
  /** Optional staleTime override for this pager query. */
  staleTime?: number;
}) {
  const {
    queryKey,
    path,
    params,
    pageSize,
    initialPage,
    pristine = true,
    prefetchNext = false,
    staleTime,
  } = opts;
  const qc = useQueryClient();
  const resetKey = JSON.stringify([queryKey, pageSize]);
  const [raw, setRaw] = useState(() => freshPager(resetKey));
  const state = pagerFor(raw, resetKey);
  const cursor = state.cursors[state.index] ?? null;

  const keyFor = useCallback(
    (c: string | null) => [...queryKey, "page", pageSize, c] as const,
    [queryKey, pageSize],
  );
  const load = useCallback(
    (c: string | null) => fetchPage<T>(path, { ...params, limit: pageSize }, c),
    [path, params, pageSize],
  );

  const seeded = !!initialPage && pristine && pageSize === DEFAULT_PAGE_SIZE && state.index === 0;
  const query = useQuery({
    queryKey: keyFor(cursor),
    queryFn: () => load(cursor),
    placeholderData: keepPreviousData,
    enabled: opts.enabled ?? true,
    ...(staleTime !== undefined ? { staleTime } : {}),
    ...(seeded ? { initialData: initialPage, initialDataUpdatedAt: Date.now() } : {}),
  });

  const nextCursor = query.data?.nextCursor ?? null;
  const settled = !query.isPlaceholderData && !query.isFetching;

  // Optionally warm the next page while the reader looks at this one (public cached lists only).
  useEffect(() => {
    if (!prefetchNext || !nextCursor || !settled) return;
    void qc.prefetchQuery({ queryKey: keyFor(nextCursor), queryFn: () => load(nextCursor) });
  }, [prefetchNext, nextCursor, settled, qc, keyFor, load]);

  const next = useCallback(() => {
    if (nextCursor) setRaw(advancePager(state, nextCursor));
  }, [nextCursor, state]);
  const prev = useCallback(() => setRaw(retreatPager(state)), [state]);

  const items = query.data?.items ?? [];
  return {
    items,
    pageIndex: state.index,
    pageSize,
    hasPrev: state.index > 0,
    hasNext: !!nextCursor && !query.isPlaceholderData,
    next,
    prev,
    range: rangeLabel(state.index, pageSize, items.length),
    isPending: query.isPending,
    isFetching: query.isFetching,
    isPlaceholderData: query.isPlaceholderData,
    isError: query.isError,
  };
}
