"use client";

import { useMemo } from "react";
import Link from "next/link";
import { parseAsString, parseAsStringEnum, useQueryStates } from "nuqs";
import { Check, Plus, Star, Trash2 } from "lucide-react";

import { PAPER_TYPE_LABEL, publishStatus, type PublishStatus } from "@eee/schemas";

import { AdminTable } from "@/components/admin/admin-table";
import { ConfirmAction } from "@/components/admin/confirm-action";
import type { ColumnDef } from "@/components/admin/data-table";
import { PublishStatusChips } from "@/components/admin/status-chips";
import { SearchInput } from "@/components/shared/search-input";
import { StatusPill } from "@/components/shared/status-pill";
import { Button } from "@/components/ui/button";
import { approvePaperAction, deletePaperAction } from "@/features/papers/actions";
import { joinNames } from "@/lib/format";
import { keys } from "@/lib/query/keys";
import type { PaperAdminRow } from "@/app/api/admin/papers/route";

export function PapersAdminTable() {
  const [filters, setFilters] = useQueryStates({
    status: parseAsStringEnum([...publishStatus.options]),
    q: parseAsString.withDefault(""),
  });
  const params = useMemo(() => ({ status: filters.status, q: filters.q || null }), [filters]);
  const columns = useMemo<ColumnDef<PaperAdminRow, unknown>[]>(
    () => [
      {
        id: "title",
        header: "Paper",
        accessorFn: (r) => r.title,
        cell: ({ row }) => (
          <div className="min-w-0 max-w-[9rem] sm:max-w-xl">
            <p className="flex items-center gap-1.5 font-medium">
              {row.original.featured ? (
                <Star className="fill-warning text-warning size-3.5 shrink-0" />
              ) : null}
              <span className="truncate">{row.original.title}</span>
            </p>
            <p className="text-muted-foreground truncate text-xs">
              {joinNames(row.original.authorNames, 3)}
            </p>
          </div>
        ),
      },
      {
        id: "year",
        header: "Year",
        accessorFn: (r) => r.year,
        cell: ({ row }) => <span className="num">{row.original.year}</span>,
        meta: { className: "hidden sm:table-cell" },
      },
      {
        id: "type",
        header: "Type",
        accessorFn: (r) => r.type,
        cell: ({ row }) => PAPER_TYPE_LABEL[row.original.type],
        meta: { className: "hidden md:table-cell" },
      },
      {
        id: "venue",
        header: "Venue",
        accessorFn: (r) => r.venue,
        cell: ({ row }) => (
          <span className="text-muted-foreground line-clamp-1 text-xs">
            {row.original.venue ?? "—"}
          </span>
        ),
        meta: { className: "hidden lg:table-cell max-w-xs" },
      },
      {
        id: "status",
        header: "Status",
        accessorFn: (r) => r.status,
        cell: ({ row }) => <StatusPill status={row.original.status} />,
      },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        meta: { align: "right" as const },
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1">
            {row.original.status === "review" ? (
              <ConfirmAction
                action={() => approvePaperAction(row.original.id)}
                title="Approve & publish this paper?"
                description={`“${row.original.title}” will be published to the public site and each author's profile.`}
                confirmLabel="Approve & publish"
                successMessage="Paper approved and published"
                invalidate={[["admin", "table", "papers"], ["papers"], ["search"]]}
                variant="outline"
                size="sm"
              >
                <Check className="size-3.5" aria-hidden="true" />
                <span className="sr-only sm:not-sr-only">Approve</span>
              </ConfirmAction>
            ) : null}
            <ConfirmAction
              action={() => deletePaperAction(row.original.id)}
              title="Delete this paper?"
              description={`“${row.original.title}” will be removed from the site and from each author's profile.`}
              confirmLabel="Delete"
              successMessage="Paper deleted"
              invalidate={[["admin", "table", "papers"], ["papers"], ["search"]]}
              variant="ghost"
              size="icon-sm"
            >
              <Trash2 className="text-muted-foreground size-4" aria-hidden="true" />
              <span className="sr-only">Delete {row.original.title}</span>
            </ConfirmAction>
          </div>
        ),
      },
    ],
    [],
  );
  return (
    <AdminTable<PaperAdminRow>
      queryKey={keys.admin.table("papers", params)}
      path="/api/admin/papers"
      params={params}
      columns={columns}
      rowHref={(r) => `/portal/admin/papers/${r.id}/edit`}
      emptyMessage="No papers match."
      toolbar={
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              value={filters.q}
              onChange={(v) => void setFilters({ q: v || null })}
              placeholder="Search title, author or venue"
              className="w-full sm:w-80"
            />
            <Button asChild className="press sm:ml-auto">
              <Link href="/portal/admin/papers/new">
                <Plus className="size-4" /> Add paper
              </Link>
            </Button>
          </div>
          <PublishStatusChips
            value={filters.status ?? ""}
            onChange={(v) => void setFilters({ status: v ? (v as PublishStatus) : null })}
          />
        </div>
      }
    />
  );
}
