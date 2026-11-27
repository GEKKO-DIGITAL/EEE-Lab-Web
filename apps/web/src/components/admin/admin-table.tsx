"use client";

import type { QueryKey } from "@tanstack/react-query";

import { DataTable, type ColumnDef } from "@/components/admin/data-table";
import { LoadMore } from "@/components/shared/load-more";
import { flatten, useInfiniteList } from "@/hooks/use-infinite-list";
import type { ListParams } from "@/lib/query/fetcher";

/** Cursor-paginated admin table backed by a `/api/admin/*` route. */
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
  params: ListParams;
  columns: ColumnDef<T, unknown>[];
  rowHref?: (row: T) => string | null;
  onRowClick?: (row: T) => void;
  emptyMessage?: string;
  toolbar?: React.ReactNode;
  dense?: boolean;
}) {
  const query = useInfiniteList<T>({ queryKey, path, params });
  const rows = flatten(query.data);
  return (
    <div className="flex flex-col gap-4">
      {toolbar}
      <div
        className={query.isPlaceholderData ? "opacity-60 transition-opacity" : "transition-opacity"}
      >
        <DataTable
          columns={columns}
          data={rows}
          loading={query.isPending || query.isFetchingNextPage}
          rowHref={rowHref}
          onRowClick={onRowClick}
          emptyMessage={emptyMessage}
          dense={dense}
        />
      </div>
      {query.isError ? (
        <p className="text-muted-foreground text-center text-sm">
          We couldn't load this list. Please try again.
        </p>
      ) : null}
      <LoadMore
        hasMore={!!query.hasNextPage}
        loading={query.isFetchingNextPage}
        onLoad={() => void query.fetchNextPage()}
      />
    </div>
  );
}
