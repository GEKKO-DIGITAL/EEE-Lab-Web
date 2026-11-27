"use client";

import { useMemo } from "react";
import Link from "next/link";
import { parseAsString, parseAsStringEnum, useQueryStates } from "nuqs";
import { ExternalLink, Link2, Plus } from "lucide-react";

import { personType, type PersonType } from "@eee/schemas";

import { AdminTable } from "@/components/admin/admin-table";
import type { ColumnDef } from "@/components/admin/data-table";
import { FilterChips } from "@/components/shared/filter-chips";
import { SearchInput } from "@/components/shared/search-input";
import { StatusPill } from "@/components/shared/status-pill";
import { Button } from "@/components/ui/button";
import { formatRelative } from "@/lib/format";
import { keys } from "@/lib/query/keys";
import type { PersonAdminRow } from "@/app/api/admin/people/route";

const TYPE_LABEL: Record<PersonType, string> = {
  student: "Students",
  alumni: "Alumni",
  teacher: "Faculty",
  staff: "Staff",
};
const VIS_TONE: Record<string, string> = {
  public: "published",
  members: "submitted",
  hidden: "archived",
};

export function PeopleAdminTable() {
  const [filters, setFilters] = useQueryStates({
    type: parseAsStringEnum([...personType.options]),
    q: parseAsString.withDefault(""),
  });
  const params = useMemo(
    () => ({ limit: 30, type: filters.type, q: filters.q || null }),
    [filters],
  );

  const columns = useMemo<ColumnDef<PersonAdminRow, unknown>[]>(
    () => [
      {
        id: "name",
        header: "Name",
        accessorFn: (r) => r.fullName,
        cell: ({ row }) => (
          <div className="min-w-0">
            <p className="truncate font-medium">{row.original.fullName}</p>
            <p className="text-muted-foreground truncate text-xs">
              {row.original.type === "teacher" || row.original.type === "staff"
                ? (row.original.designation ?? "—")
                : [
                    row.original.studentId,
                    row.original.batch ? `Batch ${row.original.batch}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "—"}
            </p>
          </div>
        ),
      },
      {
        id: "type",
        header: "Type",
        accessorFn: (r) => r.type,
        cell: ({ row }) => <span className="capitalize">{row.original.type}</span>,
        meta: { className: "hidden sm:table-cell" },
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
      },
      {
        id: "counts",
        header: "Work",
        enableSorting: false,
        meta: { className: "hidden md:table-cell" },
        cell: ({ row }) => (
          <span className="num text-muted-foreground text-xs">
            {row.original.paperCount} papers · {row.original.projectCount} projects
          </span>
        ),
      },
      {
        id: "linked",
        header: "Account",
        enableSorting: false,
        meta: { className: "hidden md:table-cell" },
        cell: ({ row }) =>
          row.original.linked ? (
            <span className="text-success inline-flex items-center gap-1 text-xs">
              <Link2 className="size-3" /> Linked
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
          <span className="num text-muted-foreground text-xs">
            {formatRelative(row.original.updatedAt)}
          </span>
        ),
        meta: { className: "hidden lg:table-cell" },
      },
      {
        id: "open",
        header: "",
        enableSorting: false,
        meta: { align: "right" as const },
        cell: ({ row }) => (
          <Button variant="ghost" size="icon-sm" asChild data-no-row>
            <a
              href={`/people/${row.original.slug}`}
              target="_blank"
              rel="noreferrer"
              aria-label="View public profile"
            >
              <ExternalLink className="size-4" />
            </a>
          </Button>
        ),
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
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              value={filters.q}
              onChange={(v) => void setFilters({ q: v || null })}
              placeholder="Search name or student ID"
              className="w-full sm:w-80"
            />
            <Button asChild className="press sm:ml-auto">
              <Link href="/portal/admin/people/new">
                <Plus className="size-4" /> Add person
              </Link>
            </Button>
          </div>
          <FilterChips
            value={filters.type ?? ""}
            onChange={(v) => void setFilters({ type: v ? (v as PersonType) : null })}
            options={personType.options.map((t) => ({ value: t, label: TYPE_LABEL[t] }))}
            allLabel="Everyone"
          />
        </div>
      }
    />
  );
}
