"use client";

import { useMemo } from "react";
import { BookOpen } from "lucide-react";
import { parseAsInteger, parseAsString, useQueryStates } from "nuqs";

import {
  PAPER_TYPE_LABEL,
  paperType,
  type Page,
  type PaperPublic,
  type ResearchAreaPublic,
} from "@eee/schemas";

import { PaperRow } from "@/components/cards/paper-row";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterChips } from "@/components/shared/filter-chips";
import { PagedList } from "@/components/shared/paged-list";
import { SearchInput } from "@/components/shared/search-input";
import { RowListSkeleton } from "@/components/shared/skeletons";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { keys } from "@/lib/query/keys";

const PAGE_SIZE = 20;

export function PapersBrowser({
  initialPage,
  years,
  areas,
}: {
  initialPage: Page<PaperPublic>;
  years: number[];
  areas: ResearchAreaPublic[];
}) {
  const [f, setF] = useQueryStates(
    {
      q: parseAsString.withDefault(""),
      year: parseAsInteger,
      type: parseAsString.withDefault(""),
      area: parseAsString.withDefault(""),
    },
    { history: "replace", shallow: true },
  );
  const params = useMemo(
    () => ({
      q: f.q || null,
      year: f.year ?? null,
      type: f.type || null,
      area: f.area || null,
      limit: PAGE_SIZE,
    }),
    [f],
  );
  const pristine = !f.q && !f.year && !f.type && !f.area;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <SearchInput
          value={f.q}
          onChange={(q) => void setF({ q })}
          placeholder="Search title, author or venue"
          className="w-full lg:max-w-md"
        />
        <div className="flex gap-2">
          <Select
            value={f.year ? String(f.year) : "all"}
            onValueChange={(v) => void setF({ year: v === "all" ? null : Number(v) })}
          >
            <SelectTrigger className="w-32" aria-label="Year">
              <SelectValue placeholder="Year" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All years</SelectItem>
              {years.map((y) => (
                <SelectItem key={y} value={String(y)} className="num">
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={f.area || "all"}
            onValueChange={(v) => void setF({ area: v === "all" ? "" : v })}
          >
            <SelectTrigger className="w-56" aria-label="Research area">
              <SelectValue placeholder="Research area" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All research areas</SelectItem>
              {areas.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <FilterChips
        ariaLabel="Publication type"
        value={f.type}
        onChange={(type) => void setF({ type })}
        options={paperType.options.map((t) => ({ value: t, label: PAPER_TYPE_LABEL[t] }))}
        allLabel="All types"
      />
      <PagedList<PaperPublic>
        queryKey={keys.papers.list(params)}
        path="/api/papers"
        params={params}
        initialPage={initialPage}
        pristine={pristine}
        className="bg-card rounded-xl border px-4"
        renderItem={(p) => <PaperRow key={p.id} paper={p} />}
        skeleton={<RowListSkeleton count={10} />}
        empty={
          <EmptyState
            icon={BookOpen}
            title="No publications match"
            description="Try another year, type or spelling."
          />
        }
      />
    </div>
  );
}
