"use client";

import type { QueryKey } from "@tanstack/react-query";

import { DataTable, type ColumnDef } from "@/components/admin/data-table";
import { PaginationBar } from "@/components/shared/pagination-bar";
import { usePageSize } from "@/hooks/use-list-state";
import { usePager } from "@/hooks/use-pager";
import type { ListParams } from "@/lib/query/fetcher";

/** Cursor-paginated admin table (10, 20, 30 or 50 rows per page) backed by a `/api/admin/*` route. */
export function AdminTable<T extends { id: string }>({
  queryKey,
  path,
  params,
  columns,
  rowHref,
  onRowClick,
  emptyMessage,
  toolbar,
  dense,
}: {
  queryKey: QueryKey;
  path: string;
  /** Filters only. Page size and cursor are managed here. */
  params: ListParams;
  columns: ColumnDef<T, unknown>[];
  rowHref?: (row: T) => string | null;
  onRowClick?: (row: T) => void;
  emptyMessage?: string;
  toolbar?: React.ReactNode;
  dense?: boolean;
}) {
  const [pageSize, setPageSize] = usePageSize();
  const pager = usePager<T>({
    queryKey,
    path,
    params,
    pageSize,
    prefetchNext: false,
    staleTime: 30_000,
  });
  return (
    <div className="flex flex-col gap-4">
      {toolbar}
      <div
        className={pager.isPlaceholderData ? "opacity-60 transition-opacity" : "transition-opacity"}
        aria-busy={pager.isFetching}
      >
        <DataTable
          columns={columns}
          data={pager.items}
          loading={pager.isPending || (pager.isPlaceholderData && pager.items.length === 0)}
          rowHref={rowHref}
          onRowClick={onRowClick}
          emptyMessage={emptyMessage}
          dense={dense}
        />
      </div>
      {pager.isError ? (
        <p className="text-muted-foreground text-center text-sm">
          We couldn&apos;t load this list. Please try again.
        </p>
      ) : null}
      {pager.items.length > 0 || pager.hasPrev ? (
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
    </div>
  );
}
