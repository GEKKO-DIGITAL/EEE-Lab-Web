"use client";

import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { isClickThroughBlocked } from "@/lib/ui/block-click-through";
import { cn } from "@/lib/utils";

export type { ColumnDef };

/**
 * Presentational TanStack Table. Client-side sorting over the rows currently
 * loaded; pagination is handled by the caller (cursor pages appended).
 */
export function DataTable<T>({
  columns,
  data,
  loading,
  rowHref,
  onRowClick,
  emptyMessage = "Nothing here yet.",
  dense,
  sortable = true,
  className,
}: {
  columns: ColumnDef<T, unknown>[];
  data: T[];
  loading?: boolean;
  rowHref?: (row: T) => string | null;
  onRowClick?: (row: T) => void;
  emptyMessage?: string;
  dense?: boolean;
  /** Header sorting over the rows on screen. Off for lists whose order comes from the server. */
  sortable?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const [sorting, setSorting] = useState<SortingState>([]);
  const table = useReactTable({
    data,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    enableSorting: sortable,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });
  const rows = table.getRowModel().rows;

  return (
    <div
      aria-busy={loading || undefined}
      className={cn("bg-card overflow-hidden rounded-xl border", className)}
    >
      <div className="overflow-x-auto">
        <Table>
          <TableHeader className="bg-muted/40">
            {table.getHeaderGroups().map((hg) => (
              <TableRow key={hg.id} className="hover:bg-transparent">
                {hg.headers.map((h) => {
                  const sortable = h.column.getCanSort();
                  const dir = h.column.getIsSorted();
                  const meta = (h.column.columnDef.meta ?? {}) as {
                    className?: string;
                    align?: "right";
                  };
                  return (
                    <TableHead
                      key={h.id}
                      className={cn(
                        "text-muted-foreground h-10 text-[11px] font-semibold uppercase tracking-wider",
                        meta.align === "right" && "text-right",
                        meta.className,
                      )}
                      style={{ width: h.getSize() !== 150 ? h.getSize() : undefined }}
                    >
                      {h.isPlaceholder ? null : sortable ? (
                        <button
                          type="button"
                          onClick={h.column.getToggleSortingHandler()}
                          className="hover:text-foreground inline-flex items-center gap-1"
                        >
                          {flexRender(h.column.columnDef.header, h.getContext())}
                          {dir === "asc" ? (
                            <ArrowUp className="size-3" />
                          ) : dir === "desc" ? (
                            <ArrowDown className="size-3" />
                          ) : (
                            <ArrowUpDown className="size-3 opacity-40" />
                          )}
                        </button>
                      ) : (
                        flexRender(h.column.columnDef.header, h.getContext())
                      )}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {rows.length === 0 && !loading ? (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={columns.length}
                  className="text-muted-foreground h-28 text-center text-sm"
                >
                  {emptyMessage}
                </TableCell>
              </TableRow>
            ) : null}
            {rows.map((row) => {
              const href = rowHref?.(row.original) ?? null;
              const clickable = !!href || !!onRowClick;
              return (
                <TableRow
                  key={row.id}
                  className={cn(clickable && "cursor-pointer")}
                  onClick={(e) => {
                    if (isClickThroughBlocked()) return;
                    if (
                      (e.target as HTMLElement).closest(
                        "a,button,[role=menuitem],[role=option],[data-no-row],[data-radix-popper-content-wrapper],[data-slot=popover-content],[data-slot=dialog-content],[data-slot=dialog-overlay]",
                      )
                    )
                      return;
                    if (onRowClick) onRowClick(row.original);
                    else if (href) router.push(href);
                  }}
                >
                  {row.getVisibleCells().map((cell) => {
                    const meta = (cell.column.columnDef.meta ?? {}) as {
                      className?: string;
                      align?: "right";
                    };
                    return (
                      <TableCell
                        key={cell.id}
                        className={cn(
                          dense ? "py-1.5" : "py-2.5",
                          "text-sm",
                          meta.align === "right" && "text-right",
                          meta.className,
                        )}
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    );
                  })}
                </TableRow>
              );
            })}
            {loading
              ? Array.from({ length: rows.length === 0 ? 8 : 3 }).map((_, i) => (
                  <TableRow key={`sk-${i}`} className="hover:bg-transparent">
                    {columns.map((c, j) => {
                      const meta = (c.meta ?? {}) as { className?: string };
                      return (
                        <TableCell key={j} className={cn("py-3", meta.className)}>
                          <Skeleton className={cn("h-4 max-w-full", j === 0 ? "w-40" : "w-20")} />
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))
              : null}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
