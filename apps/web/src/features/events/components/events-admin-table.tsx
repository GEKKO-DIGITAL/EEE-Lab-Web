"use client";

import { useMemo } from "react";
import Link from "next/link";
import { parseAsStringEnum, useQueryStates } from "nuqs";
import { Plus, Star, Trash2 } from "lucide-react";

import {
  EVENT_TYPE_LABEL,
  formatEventWhere,
  publishStatus,
  type PublishStatus,
} from "@eee/schemas";

import { AdminTable } from "@/components/admin/admin-table";
import { ConfirmAction } from "@/components/admin/confirm-action";
import type { ColumnDef } from "@/components/admin/data-table";
import { PublishStatusChips } from "@/components/admin/status-chips";
import { StatusPill } from "@/components/shared/status-pill";
import { Button } from "@/components/ui/button";
import { deleteEventAction } from "@/features/events/actions";
import { formatDate, formatTime } from "@/lib/format";
import { keys } from "@/lib/query/keys";
import type { EventAdminRow } from "@/app/api/admin/events/route";

export function EventsAdminTable() {
  const [filters, setFilters] = useQueryStates({
    status: parseAsStringEnum([...publishStatus.options]),
  });
  const params = useMemo(() => ({ status: filters.status }), [filters]);
  const columns = useMemo<ColumnDef<EventAdminRow, unknown>[]>(
    () => [
      {
        id: "title",
        header: "Event",
        accessorFn: (r) => r.title,
        cell: ({ row }) => (
          <div className="min-w-0 max-w-[11rem] sm:max-w-sm md:max-w-lg">
            <p className="flex items-center gap-1.5 font-medium">
              {row.original.featured ? (
                <Star className="fill-warning text-warning size-3.5 shrink-0" />
              ) : null}
              <span className="truncate">{row.original.title}</span>
            </p>
            <p className="text-muted-foreground truncate text-xs">
              {EVENT_TYPE_LABEL[row.original.type]} · {formatEventWhere(row.original, "TBA")} ·{" "}
              {row.original.audience}
            </p>
          </div>
        ),
      },
      {
        id: "start",
        header: "When",
        accessorFn: (r) => r.startAt,
        cell: ({ row }) => (
          <span className="num whitespace-nowrap text-xs">
            {formatDate(row.original.startAt)} · {formatTime(row.original.startAt)}
          </span>
        ),
        meta: { className: "hidden sm:table-cell" },
      },
      {
        id: "reg",
        header: "Registrations",
        accessorFn: (r) => r.registeredCount,
        cell: ({ row }) => (
          <span className="num text-muted-foreground text-xs">
            {row.original.registrationOpen
              ? `${row.original.registeredCount}${row.original.capacity ? ` / ${row.original.capacity}` : ""}`
              : "Closed"}
          </span>
        ),
        meta: { className: "hidden md:table-cell" },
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
          <ConfirmAction
            action={() => deleteEventAction(row.original.id)}
            title="Delete this event?"
            description={
              row.original.registeredCount > 0
                ? `${row.original.registeredCount} people registered. They won't be notified automatically.`
                : "This cannot be undone."
            }
            confirmLabel="Delete"
            successMessage="Event deleted"
            invalidate={[["admin", "table", "events"]]}
            variant="ghost"
            size="icon-sm"
          >
            <Trash2 className="text-muted-foreground size-4" />
          </ConfirmAction>
        ),
      },
    ],
    [],
  );
  return (
    <AdminTable<EventAdminRow>
      queryKey={keys.admin.table("events", params)}
      path="/api/admin/events"
      params={params}
      columns={columns}
      rowHref={(r) => `/portal/admin/events/${r.id}/edit`}
      emptyMessage="No events match."
      toolbar={
        <div className="flex flex-col gap-3">
          <div className="flex justify-end">
            <Button asChild className="press">
              <Link href="/portal/admin/events/new">
                <Plus className="size-4" /> New event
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
