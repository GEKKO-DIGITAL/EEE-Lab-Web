"use client";

import Link from "next/link";
import { SearchX } from "lucide-react";
import { parseAsString, parseAsStringEnum, useQueryStates } from "nuqs";

import { SEARCH_DOC_TYPES, type SearchDocType } from "@eee/search";

import { EmptyState } from "@/components/shared/empty-state";
import { FilterChips } from "@/components/shared/filter-chips";
import { SearchInput } from "@/components/shared/search-input";
import { Skeleton } from "@/components/ui/skeleton";
import { SEARCH_TYPE_LABEL } from "@/features/search/params";

import { SearchHitIcon } from "./search-hit-icon";
import { useSearch } from "../use-search";

export function SearchResults() {
  const [f, setF] = useQueryStates(
    {
      q: parseAsString.withDefault(""),
      type: parseAsStringEnum<SearchDocType>([...SEARCH_DOC_TYPES]),
    },
    { history: "replace", shallow: true },
  );
  const { data, isFetching, isPlaceholderData, isError } = useSearch(f.q, f.type ?? null, 50);
  const active = f.q.trim().length >= 2;

  return (
    <div className="flex flex-col gap-6">
      <SearchInput
        value={f.q}
        onChange={(q) => void setF({ q })}
        placeholder="Search by name, student ID, title or keyword"
        autoFocus
        className="max-w-2xl"
      />
      <FilterChips
        ariaLabel="Result type"
        value={f.type ?? ""}
        onChange={(v) => void setF({ type: (v || null) as SearchDocType | null })}
        options={SEARCH_DOC_TYPES.map((t) => ({ value: t, label: SEARCH_TYPE_LABEL[t] }))}
        allLabel="Everything"
      />

      {!active ? (
        <p className="text-muted-foreground text-sm">
          Type at least two characters. People can be found by first name, last name, full name or
          student ID.
        </p>
      ) : isFetching && (!data || (isPlaceholderData && data.length === 0)) ? (
        <ul aria-busy="true" className="bg-card flex flex-col divide-y rounded-xl border">
          {Array.from({ length: 6 }).map((_, i) => (
            <li key={i} className="flex items-center gap-3 p-4">
              <Skeleton className="size-9 rounded-md" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-3 w-1/3" />
              </div>
            </li>
          ))}
        </ul>
      ) : isError ? (
        <EmptyState
          icon={SearchX}
          title="Search is unavailable right now"
          description="Please try again in a moment."
        />
      ) : !isFetching && (data?.length ?? 0) === 0 ? (
        <EmptyState
          icon={SearchX}
          title={`No results for “${f.q.trim()}”`}
          description="Check the spelling, or try a shorter part of the name."
        />
      ) : (
        <ul
          className={`bg-card flex flex-col divide-y rounded-xl border transition-opacity ${isFetching ? "opacity-70" : ""}`}
          aria-live="polite"
        >
          {data!.map((h) => (
            <li key={h.id}>
              <Link
                href={h.href}
                className="hover:bg-accent/50 flex items-center gap-3 p-4 transition-colors"
              >
                <span className="bg-accent text-accent-foreground flex size-9 shrink-0 items-center justify-center rounded-md">
                  <SearchHitIcon type={h.type} className="size-4" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[15px] font-medium">{h.title}</span>
                  {h.subtitle ? (
                    <span className="text-muted-foreground truncate text-sm">{h.subtitle}</span>
                  ) : null}
                </span>
                <span className="num text-muted-foreground hidden text-[10px] font-semibold uppercase tracking-wider sm:inline">
                  {SEARCH_TYPE_LABEL[h.type]}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
