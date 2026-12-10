"use client";

import { useEffect, useRef } from "react";
import type { QueryKey } from "@tanstack/react-query";

import type { Page } from "@eee/schemas";

import { DataTable, type ColumnDef } from "@/components/admin/data-table";
import { PaginationBar } from "@/components/shared/pagination-bar";
import { ViewToggle } from "@/components/shared/view-toggle";
import { usePageSize, useViewMode } from "@/hooks/use-list-state";
import { usePager } from "@/hooks/use-pager";
import type { ListParams } from "@/lib/query/fetcher";
import { cn } from "@/lib/utils";

type Props<T extends { id: string }> = {
  queryKey: QueryKey;
  path: string;
  /** Filters only. Page size and cursor are managed here. */
  params: ListParams;
  /** Server-rendered first page (`DEFAULT_PAGE_SIZE` rows); used only when `pristine`. */
  initialPage?: Page<T>;
  pristine: boolean;
  /** Grid / list view of one item. */
  renderItem: (item: T, index: number) => React.ReactNode;
  /** Shown while the grid / list view loads. */
  skeleton: React.ReactNode;
  empty: React.ReactNode;
  /** Wrapper classes for the grid / list view. */
  className?: string;
  as?: "div" | "ul";
  /** When set, a Table | Grid (or Table | List) toggle appears. */
  columns?: ColumnDef<T, unknown>[];
  rowHref?: (item: T) => string | null;
  /** Name of the non-table view: "Grid" (cards, default) or "List" (stacked rows). */
  gridLabel?: "Grid" | "List";
};

/**
 * Cursor-paginated list: server-rendered first page, then numbered pages with a
 * rows-per-page picker (10, 20, 30, 50). Grid by default for card grids; Table by default for List toggles.
 */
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
  columns,
  rowHref,
  gridLabel = "Grid",
}: Props<T>) {
  const [pageSize, setPageSize] = usePageSize();
  const [view, setView] = useViewMode(gridLabel === "Grid" ? "grid" : "table");
  const pager = usePager<T>({
    queryKey,
    path,
    params,
    pageSize,
    initialPage,
    pristine,
    prefetchNext: true,
  });
  const mode = columns ? view : "grid";
  const Wrapper = as;

  // After Next / Previous, bring the top of the list back into view.
  const root = useRef<HTMLDivElement>(null);
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const el = root.current;
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "start" });
  }, [pager.pageIndex]);

  const isRefetchingEmpty = pager.isPlaceholderData && pager.items.length === 0;
  const isLoadingList = pager.isPending || isRefetchingEmpty;
  const showErrorOnly = pager.isError && pager.items.length === 0;
  const showEmpty = !isLoadingList && !pager.isError && pager.items.length === 0;

  return (
    <div ref={root} className="flex scroll-mt-20 flex-col gap-4">
      {columns ? (
        <div className="flex justify-end">
          <ViewToggle value={view} onChange={setView} gridLabel={gridLabel} />
        </div>
      ) : null}

      {showErrorOnly ? null : showEmpty ? (
        empty
      ) : mode === "table" && columns ? (
        <div
          className={cn("transition-opacity", pager.isPlaceholderData && "opacity-60")}
          aria-busy={pager.isFetching}
        >
          <DataTable
            columns={columns}
            data={pager.items}
            loading={isLoadingList}
            rowHref={rowHref}
            sortable={false}
          />
        </div>
      ) : isLoadingList ? (
        <div aria-busy="true">{skeleton}</div>
      ) : (
        <Wrapper
          className={cn("transition-opacity", pager.isPlaceholderData && "opacity-60", className)}
          aria-busy={pager.isFetching}
        >
          {pager.items.map((item, i) => renderItem(item, i))}
        </Wrapper>
      )}

      {!isLoadingList && !showEmpty && !showErrorOnly ? (
        <PaginationBar
          pageIndex={pager.pageIndex}
          pageSize={pageSize}
          range={pager.range}
          hasPrev={pager.hasPrev}
          hasNext={pager.hasNext}
          busy={pager.isFetching}
          onPrev={pager.prev}
          onNext={pager.next}
          onPageSize={setPageSize}
        />
      ) : null}

      {pager.isError ? (
        <p className="text-muted-foreground text-center text-sm">
          We couldn&apos;t load this list right now. Please try again.
        </p>
      ) : null}
    </div>
  );
}
