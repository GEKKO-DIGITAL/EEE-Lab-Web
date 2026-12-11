"use client";

import { useCallback, useMemo } from "react";
import Link from "next/link";
import { parseAsString, useQueryStates } from "nuqs";
import { UsersRound } from "lucide-react";

import type { Page, PersonPublic, PersonType } from "@eee/schemas";

import type { ColumnDef } from "@/components/admin/data-table";
import { PersonCard } from "@/components/cards/person-card";
import { EmptyState } from "@/components/shared/empty-state";
import { PagedList } from "@/components/shared/paged-list";
import { PersonPhoto } from "@/components/shared/person-photo";
import { SearchInput } from "@/components/shared/search-input";
import { PeopleGridSkeleton } from "@/components/shared/skeletons";
import {
  PeopleFilterControl,
  type FilterOption,
} from "@/features/people/components/people-filter-control";
import { flagOf } from "@/lib/country";
import { keys } from "@/lib/query/keys";

const hrefFor = (p: PersonPublic) => `/people/${p.slug}`;

function detailOf(p: PersonPublic): string {
  if (p.type === "teacher") return p.designation ?? "Supervisor";
  if (p.type === "alumni")
    return [p.currentPosition, p.currentOrganization].filter(Boolean).join(" \u00b7 ");
  return p.headline ?? "";
}

function peopleColumns(type: PersonType): ColumnDef<PersonPublic, unknown>[] {
  const cols: ColumnDef<PersonPublic, unknown>[] = [
    {
      id: "name",
      header: "Name",
      cell: ({ row }) => (
        <Link
          href={hrefFor(row.original)}
          className="group flex min-w-0 max-w-[12rem] items-center gap-3 sm:max-w-xs"
        >
          <span className="relative block aspect-[4/5] w-8 shrink-0">
            <PersonPhoto person={row.original} fill rounded="rounded-md" sizes="32px" />
          </span>
          <span className="group-hover:text-primary truncate font-medium">
            {row.original.fullName}
          </span>
        </Link>
      ),
    },
    {
      id: "detail",
      header: type === "teacher" ? "Designation" : type === "alumni" ? "Now" : "About",
      cell: ({ row }) => (
        <span className="text-muted-foreground block max-w-[20rem] truncate">
          {detailOf(row.original)}
        </span>
      ),
      meta: { className: "hidden sm:table-cell" },
    },
  ];
  if (type === "alumni") {
    cols.push({
      id: "gradYear",
      header: "Graduated",
      cell: ({ row }) => (
        <span className="num text-muted-foreground">{row.original.graduationYear ?? "—"}</span>
      ),
    });
    cols.push({
      id: "country",
      header: "Country",
      cell: ({ row }) => {
        const c = row.original.country?.trim();
        if (!c) return <span className="text-muted-foreground">—</span>;
        const flag = flagOf(c);
        return (
          <span className="text-muted-foreground inline-flex items-center gap-1 whitespace-nowrap">
            {flag ? <span aria-hidden="true">{flag}</span> : null}
            {c}
          </span>
        );
      },
      meta: { className: "hidden md:table-cell" },
    });
  }
  if (type !== "teacher") {
    cols.push({
      id: "batch",
      header: "Batch",
      cell: ({ row }) => (
        <span className="num text-muted-foreground">{row.original.batch ?? ""}</span>
      ),
    });
  }
  cols.push({
    id: "areas",
    header: "Research areas",
    cell: ({ row }) => (
      <span className="text-muted-foreground block max-w-[18rem] truncate">
        {row.original.researchAreaNames.slice(0, 2).join(", ")}
      </span>
    ),
    meta: { className: "hidden lg:table-cell" },
  });
  cols.push({
    id: "count",
    header: type === "teacher" ? "Papers" : "Projects",
    cell: ({ row }) => (
      <span className="num text-muted-foreground">
        {type === "teacher" ? row.original.paperCount : row.original.projectCount}
      </span>
    ),
    meta: { className: "hidden md:table-cell" },
  });
  return cols;
}

export function PeopleDirectory({
  type,
  mentorOnly = false,
  initialPage,
  batches,
  supervisors = [],
  countries = [],
}: {
  type: PersonType;
  mentorOnly?: boolean;
  initialPage: Page<PersonPublic>;
  batches: string[];
  supervisors?: FilterOption[];
  countries?: FilterOption[];
}) {
  const [filters, setFilters] = useQueryStates(
    {
      q: parseAsString.withDefault(""),
      batch: parseAsString.withDefault(""),
      gender: parseAsString.withDefault(""),
      supervisor: parseAsString.withDefault(""),
      country: parseAsString.withDefault(""),
    },
    { history: "replace", shallow: true },
  );

  const params = useMemo(
    () => ({
      type,
      mentor: mentorOnly ? "true" : null,
      q: filters.q || null,
      batch: filters.batch || null,
      gender: filters.gender || null,
      supervisor: type === "student" ? filters.supervisor || null : null,
      country: type === "alumni" ? filters.country || null : null,
    }),
    [
      type,
      mentorOnly,
      filters.q,
      filters.batch,
      filters.gender,
      filters.supervisor,
      filters.country,
    ],
  );
  const pristine =
    !filters.q && !filters.batch && !filters.gender && !filters.supervisor && !filters.country;
  const columns = useMemo(() => peopleColumns(type), [type]);
  const setQ = useCallback((q: string) => void setFilters({ q }), [setFilters]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <SearchInput
          value={filters.q}
          onChange={setQ}
          placeholder={
            type === "teacher" ? "Search faculty by name" : "Search by name or student ID"
          }
          className="w-full lg:max-w-sm"
        />
        <PeopleFilterControl
          gender={filters.gender}
          batch={filters.batch}
          batches={batches}
          supervisor={filters.supervisor}
          supervisors={type === "student" ? supervisors : []}
          country={filters.country}
          countries={type === "alumni" ? countries : []}
          onGenderChange={(gender) => void setFilters({ gender })}
          onBatchChange={(batch) => void setFilters({ batch })}
          onSupervisorChange={
            type === "student" && supervisors.length > 0
              ? (supervisor) => void setFilters({ supervisor })
              : undefined
          }
          onCountryChange={
            type === "alumni" && countries.length > 0
              ? (country) => void setFilters({ country })
              : undefined
          }
          onClear={() => void setFilters({ gender: "", batch: "", supervisor: "", country: "" })}
          align="end"
        />
      </div>

      <PagedList<PersonPublic>
        queryKey={keys.people.list(params)}
        path="/api/people"
        params={params}
        initialPage={initialPage}
        pristine={pristine}
        columns={columns}
        rowHref={hrefFor}
        className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6"
        renderItem={(p) => <PersonCard key={p.id} person={p} />}
        skeleton={<PeopleGridSkeleton count={10} />}
        empty={
          <EmptyState
            icon={UsersRound}
            title="No one matches that"
            description="Try a different spelling, or clear the filters."
          />
        }
      />
    </div>
  );
}
