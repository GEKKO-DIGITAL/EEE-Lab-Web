"use client";

import { useMemo } from "react";
import Link from "next/link";
import { CalendarX2 } from "lucide-react";
import { parseAsString, parseAsStringEnum, useQueryStates } from "nuqs";

import {
  EVENT_TYPE_LABEL,
  eventType,
  formatEventWhere,
  type EventPublic,
  type Page,
} from "@eee/schemas";

import type { ColumnDef } from "@/components/admin/data-table";
import { EventCard } from "@/components/cards/event-card";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterChips } from "@/components/shared/filter-chips";
import { PagedList } from "@/components/shared/paged-list";
import { CardGridSkeleton } from "@/components/shared/skeletons";
import { Badge } from "@/components/ui/badge";
import { formatDate, formatTime } from "@/lib/format";
import { keys } from "@/lib/query/keys";
import { cn } from "@/lib/utils";

export function EventsBrowser({
  initialPage,
  hrefBase = "/events",
  registeredIds = [],
}: {
  initialPage: Page<EventPublic>;
  hrefBase?: string;
  registeredIds?: string[];
}) {
  const [f, setF] = useQueryStates(
    {
      scope: parseAsStringEnum(["upcoming", "past"]).withDefault("upcoming"),
      type: parseAsString.withDefault(""),
    },
    { history: "replace", shallow: true },
  );
  const params = useMemo(() => ({ scope: f.scope, type: f.type || null }), [f]);
  const pristine = f.scope === "upcoming" && !f.type;
  const registered = useMemo(() => new Set(registeredIds), [registeredIds]);

  const columns = useMemo<ColumnDef<EventPublic, unknown>[]>(
    () => [
      {
        id: "title",
        header: "Event",
        cell: ({ row }) => (
          <Link
            href={`${hrefBase}/${row.original.slug}`}
            className="hover:text-primary block min-w-0 max-w-[11rem] truncate font-medium sm:max-w-md md:max-w-xl"
          >
            {row.original.title}
          </Link>
        ),
      },
      {
        id: "type",
        header: "Type",
        cell: ({ row }) => (
          <Badge variant="outline" className="num text-[10px] uppercase tracking-wider">
            {EVENT_TYPE_LABEL[row.original.type]}
          </Badge>
        ),
        meta: { className: "hidden sm:table-cell" },
      },
      {
        id: "when",
        header: "When",
        cell: ({ row }) => (
          <span className="num text-muted-foreground whitespace-nowrap text-xs">
            {formatDate(row.original.startAt)} · {formatTime(row.original.startAt)}
          </span>
        ),
      },
      {
        id: "where",
        header: "Where",
        cell: ({ row }) => (
          <span className="text-muted-foreground block max-w-[16rem] truncate">
            {formatEventWhere(row.original, "To be announced")}
          </span>
        ),
        meta: { className: "hidden md:table-cell" },
      },
      {
        id: "status",
        header: "Registration",
        cell: ({ row }) => {
          const e = row.original;
          if (registered.has(e.id)) return <Badge>You&apos;re registered</Badge>;
          if (e.registrationOpen && new Date(e.startAt).getTime() > Date.now())
            return <Badge className="bg-success text-success-foreground">Open</Badge>;
          return <span className="text-muted-foreground text-xs">–</span>;
        },
        meta: { className: "hidden sm:table-cell" },
      },
    ],
    [hrefBase, registered],
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Time"
          className="bg-surface inline-flex w-fit rounded-lg border p-0.5"
        >
          {(["upcoming", "past"] as const).map((s) => (
            <button
              key={s}
              role="tab"
              aria-selected={f.scope === s}
              onClick={() => void setF({ scope: s })}
              className={cn(
                "rounded-md px-3.5 py-1.5 text-sm font-medium capitalize transition-colors",
                f.scope === s
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {s}
            </button>
          ))}
        </div>
        <FilterChips
          ariaLabel="Event type"
          value={f.type}
          onChange={(type) => void setF({ type })}
          options={eventType.options.map((t) => ({ value: t, label: EVENT_TYPE_LABEL[t] }))}
          allLabel="All types"
        />
      </div>
      <PagedList<EventPublic>
        queryKey={keys.events.list(params)}
        path="/api/events"
        params={params}
        initialPage={initialPage}
        pristine={pristine}
        columns={columns}
        rowHref={(e) => `${hrefBase}/${e.slug}`}
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4"
        renderItem={(e) => (
          <EventCard
            key={e.id}
            event={e}
            href={`${hrefBase}/${e.slug}`}
            registered={registered.has(e.id)}
          />
        )}
        skeleton={<CardGridSkeleton count={6} />}
        empty={
          <EmptyState
            icon={CalendarX2}
            title={f.scope === "upcoming" ? "Nothing scheduled yet" : "No past events here"}
            description="Check back soon or browse a different type."
          />
        }
      />
    </div>
  );
}
