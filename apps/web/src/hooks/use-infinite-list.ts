"use client";

import { useInfiniteQuery, keepPreviousData, type QueryKey } from "@tanstack/react-query";

import type { Page } from "@eee/schemas";

import { fetchPage, type ListParams } from "@/lib/query/fetcher";

/**
 * Cursor-paginated list backed by a JSON route. Filter changes keep the
 * previous page on screen (no skeleton flash); "Load more" appends.
 */
export function useInfiniteList<T>(opts: {
  queryKey: QueryKey;
  path: string;
  params: ListParams;
  initialPage?: Page<T>;
  enabled?: boolean;
}) {
  return useInfiniteQuery({
    queryKey: opts.queryKey,
    queryFn: ({ pageParam }) => fetchPage<T>(opts.path, opts.params, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    placeholderData: keepPreviousData,
    enabled: opts.enabled ?? true,
    ...(opts.initialPage
      ? {
          initialData: { pages: [opts.initialPage], pageParams: [null] },
          initialDataUpdatedAt: Date.now(),
        }
      : {}),
  });
}

export function flatten<T>(data: { pages: Page<T>[] } | undefined): T[] {
  return data?.pages.flatMap((p) => p.items) ?? [];
}
