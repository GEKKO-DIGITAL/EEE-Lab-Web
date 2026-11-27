"use client";

import { useCallback, useMemo } from "react";
import { parseAsString, useQueryStates } from "nuqs";
import { UsersRound } from "lucide-react";

import type { Page, PersonPublic, PersonType, ResearchAreaPublic } from "@eee/schemas";

import { PersonCard } from "@/components/cards/person-card";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterChips } from "@/components/shared/filter-chips";
import { LoadMore } from "@/components/shared/load-more";
import { SearchInput } from "@/components/shared/search-input";
import { PeopleGridSkeleton } from "@/components/shared/skeletons";
import { flatten, useInfiniteList } from "@/hooks/use-infinite-list";
import { keys } from "@/lib/query/keys";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 24;

export function PeopleDirectory({
  type,
  initialPage,
  batches,
  areas,
}: {
  type: PersonType;
  initialPage: Page<PersonPublic>;
  batches: string[];
  areas: ResearchAreaPublic[];
}) {
  const [filters, setFilters] = useQueryStates(
    {
      q: parseAsString.withDefault(""),
      batch: parseAsString.withDefault(""),
      area: parseAsString.withDefault(""),
    },
    { history: "replace", shallow: true },
  );

  const params = useMemo(
    () => ({
      type,
      q: filters.q || null,
      batch: filters.batch || null,
      area: filters.area || null,
      limit: PAGE_SIZE,
    }),
    [type, filters.q, filters.batch, filters.area],
  );
  const pristine = !filters.q && !filters.batch && !filters.area;

  const query = useInfiniteList<PersonPublic>({
    queryKey: keys.people.list(params),
    path: "/api/people",
    params,
    initialPage: pristine ? initialPage : undefined,
  });

  const items = flatten(query.data);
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
      {areas.length > 0 && !filters.q ? (
        <FilterChips
          ariaLabel="Research area"
          value={filters.area}
          onChange={(area) => void setFilters({ area })}
          options={areas.map((a) => ({ value: a.id, label: a.name }))}
          allLabel="All areas"
        />
      ) : null}

      {query.isPending ? (
        <PeopleGridSkeleton count={12} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={UsersRound}
          title="No one matches that"
          description="Try a different spelling, or clear the filters."
        />
      ) : (
        <div
          className={cn(
            "grid grid-cols-2 gap-4 transition-opacity sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6",
            query.isPlaceholderData && "opacity-60",
          )}
          aria-busy={query.isFetching}
        >
          {items.map((p) => (
            <PersonCard key={p.id} person={p} />
          ))}
        </div>
      )}
      <LoadMore
        hasMore={!!query.hasNextPage}
        loading={query.isFetchingNextPage}
        onLoad={() => void query.fetchNextPage()}
      />
      {query.isError ? (
        <p className="text-muted-foreground text-center text-sm">
          We couldn't load more right now. Please try again.
        </p>
      ) : null}
    </div>
  );
}
