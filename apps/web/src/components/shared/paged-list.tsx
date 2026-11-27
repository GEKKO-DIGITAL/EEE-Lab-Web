"use client";

import type { QueryKey } from "@tanstack/react-query";

import type { Page } from "@eee/schemas";

import { LoadMore } from "@/components/shared/load-more";
import { flatten, useInfiniteList } from "@/hooks/use-infinite-list";
import type { ListParams } from "@/lib/query/fetcher";
import { cn } from "@/lib/utils";

type Props<T extends { id: string }> = {
  queryKey: QueryKey;
  path: string;
  params: ListParams;
  /** Server-rendered first page; only applied when `pristine` so filters refetch. */
  initialPage?: Page<T>;
  pristine: boolean;
  renderItem: (item: T, index: number) => React.ReactNode;
  skeleton: React.ReactNode;
  empty: React.ReactNode;
  /** Wrapper for items (grid or list). */
  className?: string;
  as?: "div" | "ul";
};

/** Cursor-paginated list: RSC first page → TanStack infinite query with stale-while-filter. */
export function PagedList<T extends { id: string }>({
  queryKey,
  path,
  params,
  initialPage,
  pristine,
  renderItem,
  skeleton,
  empty,
  className,
  as = "div",
}: Props<T>) {
  const query = useInfiniteList<T>({
    queryKey,
    path,
    params,
    initialPage: pristine ? initialPage : undefined,
  });
  const items = flatten(query.data);
  const Wrapper = as;

  if (query.isPending) return <>{skeleton}</>;
  if (items.length === 0) return <>{empty}</>;

  return (
    <div className="flex flex-col gap-6">
      <Wrapper
        className={cn("transition-opacity", query.isPlaceholderData && "opacity-60", className)}
        aria-busy={query.isFetching}
      >
        {items.map((item, i) => renderItem(item, i))}
      </Wrapper>
      <LoadMore
        hasMore={!!query.hasNextPage}
        loading={query.isFetchingNextPage}
        onLoad={() => void query.fetchNextPage()}
      />
      {query.isError ? (
        <p className="text-muted-foreground text-center text-sm">
          We couldn't load more right now. Please try again.
        </p>
      ) : null}
    </div>
  );
}
