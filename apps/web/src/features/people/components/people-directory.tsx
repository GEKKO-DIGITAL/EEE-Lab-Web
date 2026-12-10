"use client";

import { useCallback, useMemo } from "react";
import Link from "next/link";
import { parseAsString, useQueryStates } from "nuqs";
import { UsersRound } from "lucide-react";

import {
  PERSON_GENDER_LABEL,
  personGender,
  type Page,
  type PersonPublic,
  type PersonType,
  type ResearchAreaPublic,
} from "@eee/schemas";

import type { ColumnDef } from "@/components/admin/data-table";
import { PersonCard } from "@/components/cards/person-card";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterChips } from "@/components/shared/filter-chips";
import { PagedList } from "@/components/shared/paged-list";
import { PersonPhoto } from "@/components/shared/person-photo";
import { SearchInput } from "@/components/shared/search-input";
import { PeopleGridSkeleton } from "@/components/shared/skeletons";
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
  areas,
}: {
  type: PersonType;
  mentorOnly?: boolean;
  initialPage: Page<PersonPublic>;
  batches: string[];
  areas: ResearchAreaPublic[];
}) {
  const [filters, setFilters] = useQueryStates(
    {
      q: parseAsString.withDefault(""),
      batch: parseAsString.withDefault(""),
      gender: parseAsString.withDefault(""),
      area: parseAsString.withDefault(""),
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
      area: filters.area || null,
    }),
    [type, mentorOnly, filters.q, filters.batch, filters.gender, filters.area],
  );
  const pristine = !filters.q && !filters.batch && !filters.gender && !filters.area;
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
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <FilterChips
            ariaLabel="Gender"
            value={filters.gender}
            onChange={(gender) => void setFilters({ gender })}
            options={personGender.options.map((g) => ({
              value: g,
              label: PERSON_GENDER_LABEL[g],
            }))}
            allLabel="All genders"
          />
          {batches.length > 0 ? (
            <FilterChips
              ariaLabel="Batch"
              value={filters.batch}
              onChange={(batch) => void setFilters({ batch })}
              options={batches.map((b) => ({ value: b, label: `Batch ${b}` }))}
              allLabel="All batches"
            />
          ) : null}
        </div>
      </div>
      {areas.length > 0 && !filters.q ? (
        <FilterChips
          ariaLabel="Research area"
          value={filters.area}
          onChange={(area) => void setFilters({ area })}
          options={areas.map((a) => ({ value: a.id, label: a.name }))}
          allLabel="All areas"
        />
      ) : null}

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
