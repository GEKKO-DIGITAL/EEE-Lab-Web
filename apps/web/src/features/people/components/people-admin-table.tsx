"use client";

import { useMemo } from "react";
import Link from "next/link";
import { parseAsBoolean, parseAsString, parseAsStringEnum, useQueryStates } from "nuqs";
import { Award, Link2, Plus, Star } from "lucide-react";

import { LAB_ROLE_LABEL, type PersonType } from "@eee/schemas";

import { AdminTable } from "@/components/admin/admin-table";
import type { ColumnDef } from "@/components/admin/data-table";
import { FilterChips } from "@/components/shared/filter-chips";
import { SearchInput } from "@/components/shared/search-input";
import { StatusPill } from "@/components/shared/status-pill";
import { Button } from "@/components/ui/button";
import { PERSON_TYPE_LABEL, PERSON_TYPE_LABEL_PLURAL } from "@/features/people/labels";
import {
  PeopleSupervisorActions,
  type PeopleSupervisorActionRow,
} from "@/features/supervisor-requests/components/people-supervisor-actions";
import type { PersonAdminRow } from "@/app/api/admin/people/route";
import { formatRelative } from "@/lib/format";
import { keys } from "@/lib/query/keys";
import { cn } from "@/lib/utils";

const VIS_TONE: Record<string, string> = {
  public: "published",
  members: "submitted",
  hidden: "archived",
};

const ADMIN_TYPE_FILTERS = ["teacher", "mentor", "alumni", "student", "staff"] as const;
type AdminTypeFilter = (typeof ADMIN_TYPE_FILTERS)[number];

const ADMIN_TYPE_FILTER_LABEL: Record<AdminTypeFilter, string> = {
  student: PERSON_TYPE_LABEL_PLURAL.student,
  alumni: PERSON_TYPE_LABEL_PLURAL.alumni,
  mentor: "Mentors",
  teacher: PERSON_TYPE_LABEL_PLURAL.teacher,
  staff: PERSON_TYPE_LABEL_PLURAL.staff,
};

export function PeopleAdminTable() {
  const [filters, setFilters] = useQueryStates({
    type: parseAsStringEnum([...ADMIN_TYPE_FILTERS]),
    q: parseAsString.withDefault(""),
    supervisorPending: parseAsBoolean.withDefault(false),
  });
  const params = useMemo(
    () => ({
      type: filters.type,
      q: filters.q || null,
      supervisorPending: filters.supervisorPending || null,
    }),
    [filters],
  );

  const columns = useMemo<ColumnDef<PersonAdminRow, unknown>[]>(
    () => [
      {
        id: "name",
        header: "Name",
        accessorFn: (r) => r.fullName,
        cell: ({ row }) => {
          const typeLabel = row.original.mentor
            ? "Mentor"
            : PERSON_TYPE_LABEL[row.original.type as PersonType];
          const sub =
            row.original.type === "teacher" || row.original.type === "staff"
              ? (row.original.designation ?? "—")
              : [row.original.studentId, row.original.batch ? `Batch ${row.original.batch}` : null]
                  .filter(Boolean)
                  .join(" · ") || "—";
          return (
            <div className="min-w-0 max-w-[12rem] sm:max-w-xs md:max-w-sm">
              <div className="flex flex-wrap items-center gap-1.5">
                {row.original.featured ? (
                  <Star
                    className="fill-warning text-warning size-3.5 shrink-0"
                    aria-label="Highlighted on homepage"
                  />
                ) : null}
                <p className="truncate font-medium">{row.original.fullName}</p>
                {row.original.mentor ? (
                  <span className="bg-primary/10 text-primary inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider">
                    <Award className="size-3" aria-hidden="true" />
                    Mentor
                  </span>
                ) : null}
                {row.original.pendingSupervisorRequest ? (
                  <StatusPill status="pending" label="Pending" className="max-sm:text-[9px]" />
                ) : null}
              </div>
              <p className="text-muted-foreground truncate text-xs">
                <span className="sm:hidden">{typeLabel} · </span>
                {sub}
              </p>
            </div>
          );
        },
      },
      {
        id: "type",
        header: "Type",
        accessorFn: (r) => r.type,
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-sm">
            {row.original.mentor ? "Mentor" : PERSON_TYPE_LABEL[row.original.type as PersonType]}
          </span>
        ),
        meta: { className: "hidden sm:table-cell" },
      },
      {
        id: "position",
        header: "Position",
        accessorFn: (r) => r.labRole,
        cell: ({ row }) => (
          <span className="text-muted-foreground line-clamp-2 max-w-[12rem] whitespace-normal text-xs sm:max-w-[14rem]">
            {row.original.labRole ? LAB_ROLE_LABEL[row.original.labRole] : "—"}
          </span>
        ),
        meta: { className: "hidden lg:table-cell" },
      },
      {
        id: "visibility",
        header: "Visibility",
        accessorFn: (r) => r.visibility,
        cell: ({ row }) => (
          <StatusPill
            status={VIS_TONE[row.original.visibility] ?? "draft"}
            label={row.original.visibility}
          />
        ),
        meta: { className: "hidden sm:table-cell" },
      },
      {
        id: "counts",
        header: "Work",
        enableSorting: false,
        meta: { className: "hidden lg:table-cell" },
        cell: ({ row }) => (
          <span className="num text-muted-foreground whitespace-nowrap text-xs">
            {row.original.paperCount} papers · {row.original.projectCount} projects
          </span>
        ),
      },
      {
        id: "linked",
        header: "Account",
        enableSorting: false,
        meta: { className: "hidden xl:table-cell" },
        cell: ({ row }) =>
          row.original.linked ? (
            <span className="text-success inline-flex items-center gap-1 whitespace-nowrap text-xs">
              <Link2 className="size-3 shrink-0" /> Linked
            </span>
          ) : (
            <span className="text-muted-foreground text-xs">—</span>
          ),
      },
      {
        id: "updated",
        header: "Updated",
        accessorFn: (r) => r.updatedAt,
        cell: ({ row }) => (
          <span className="num text-muted-foreground whitespace-nowrap text-xs">
            {formatRelative(row.original.updatedAt)}
          </span>
        ),
        meta: { className: "hidden lg:table-cell" },
      },
      {
        id: "actions",
        header: "Actions",
        enableSorting: false,
        meta: { align: "right" as const, className: "w-12" },
        cell: ({ row }) => {
          const actionRow: PeopleSupervisorActionRow = {
            id: row.original.id,
            slug: row.original.slug,
            type: row.original.type,
            fullName: row.original.fullName,
            featured: Boolean(row.original.featured),
            mentor: Boolean(row.original.mentor),
            supervisorPersonId: row.original.supervisorPersonId,
            pendingSupervisorRequest: row.original.pendingSupervisorRequest,
            preferredSupervisorId: row.original.preferredSupervisorId,
            preferredSupervisorName: row.original.preferredSupervisorName,
          };
          return (
            <div className="flex justify-end" data-no-row>
              <PeopleSupervisorActions row={actionRow} />
            </div>
          );
        },
      },
    ],
    [],
  );

  return (
    <AdminTable<PersonAdminRow>
      queryKey={keys.admin.table("people", params)}
      path="/api/admin/people"
      params={params}
      columns={columns}
      rowHref={(r) => `/portal/admin/people/${r.id}`}
      emptyMessage="No profiles match."
      toolbar={
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <SearchInput
              value={filters.q}
              onChange={(v) => void setFilters({ q: v || null })}
              placeholder="Search name or student ID"
              className="w-full sm:max-w-80 sm:flex-1"
            />
            <Button asChild className="press w-full sm:ml-auto sm:w-auto">
              <Link href="/portal/admin/people/new">
                <Plus className="size-4" /> Add person
              </Link>
            </Button>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <FilterChips
              value={filters.type ?? ""}
              onChange={(v) => void setFilters({ type: v ? (v as AdminTypeFilter) : null })}
              options={ADMIN_TYPE_FILTERS.map((t) => ({
                value: t,
                label: ADMIN_TYPE_FILTER_LABEL[t],
              }))}
              allLabel="Everyone"
            />
            <button
              type="button"
              aria-pressed={filters.supervisorPending}
              onClick={() =>
                void setFilters({ supervisorPending: filters.supervisorPending ? null : true })
              }
              className={cn(
                "press inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[13px] font-medium transition-colors sm:ml-auto",
                filters.supervisorPending
                  ? "border-amber-600 bg-amber-500 text-white"
                  : "border-border bg-card text-foreground/80 hover:border-foreground/30 hover:text-foreground",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "size-2 rounded-full",
                  filters.supervisorPending ? "bg-white" : "bg-amber-400",
                )}
              />
              Pending
            </button>
          </div>
        </div>
      }
    />
  );
}
