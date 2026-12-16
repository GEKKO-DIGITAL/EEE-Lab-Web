"use client";

import { useMemo } from "react";
import Link from "next/link";
import { BookOpen, FileText } from "lucide-react";
import { parseAsInteger, parseAsString, useQueryStates } from "nuqs";

import {
  PAPER_TYPE_LABEL,
  paperType,
  type Page,
  type PaperPublic,
  type ResearchAreaPublic,
} from "@eee/schemas";

import type { ColumnDef } from "@/components/admin/data-table";
import { PaperAuthorList } from "@/components/cards/paper-author-list";
import { PaperRow } from "@/components/cards/paper-row";
import { QuartileBadge } from "@/components/cards/quartile-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterChips } from "@/components/shared/filter-chips";
import { PagedList } from "@/components/shared/paged-list";
import { SearchInput } from "@/components/shared/search-input";
import { RowListSkeleton } from "@/components/shared/skeletons";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { keys } from "@/lib/query/keys";

const hrefFor = (p: PaperPublic) => `/papers/${p.id}`;

const columns: ColumnDef<PaperPublic, unknown>[] = [
  {
    id: "year",
    header: "Year",
    cell: ({ row }) => <span className="num text-muted-foreground">{row.original.year}</span>,
  },
  {
    id: "title",
    header: "Title",
    cell: ({ row }) => (
      <div className="min-w-[14rem] max-w-2xl whitespace-normal">
        <Link
          href={hrefFor(row.original)}
          className="hover:text-primary line-clamp-2 font-medium leading-snug"
        >
          {row.original.title}
        </Link>
        <p className="line-clamp-1 break-words text-xs md:hidden">
          <PaperAuthorList
            authors={row.original.authors}
            authorNames={row.original.authorNames}
            maxVisible={3}
          />
        </p>
      </div>
    ),
  },
  {
    id: "authors",
    header: "Authors",
    cell: ({ row }) => (
      <div className="max-w-[16rem] whitespace-normal text-xs">
        <PaperAuthorList
          authors={row.original.authors}
          authorNames={row.original.authorNames}
          maxVisible={3}
        />
      </div>
    ),
    meta: { className: "hidden md:table-cell" },
  },
  {
    id: "venue",
    header: "Venue",
    cell: ({ row }) => (
      <span className="text-muted-foreground block max-w-[14rem] truncate italic">
        {row.original.venue ?? ""}
      </span>
    ),
    meta: { className: "hidden lg:table-cell" },
  },
  {
    id: "type",
    header: "Type",
    cell: ({ row }) => (
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge
          variant="outline"
          className="num h-5 rounded px-1.5 text-[10px] uppercase tracking-wider"
        >
          {PAPER_TYPE_LABEL[row.original.type]}
        </Badge>
        <QuartileBadge quartile={row.original.quartile} isiQuartile={row.original.isiQuartile} />
      </div>
    ),
    meta: { className: "hidden sm:table-cell" },
  },
  {
    id: "pdf",
    header: "",
    cell: ({ row }) =>
      row.original.hasPdf ? (
        <span className="text-muted-foreground inline-flex items-center gap-1 text-xs">
          <FileText className="size-3.5" /> PDF
        </span>
      ) : null,
    meta: { className: "hidden sm:table-cell" },
  },
];

export function PapersBrowser({
  initialPage,
  years,
  areas,
  authorName = null,
}: {
  initialPage: Page<PaperPublic>;
  years: number[];
  areas: ResearchAreaPublic[];
  /** Name for the `?author=` filter, resolved on the server. */
  authorName?: string | null;
}) {
  const [f, setF] = useQueryStates(
    {
      q: parseAsString.withDefault(""),
      year: parseAsInteger,
      type: parseAsString.withDefault(""),
      area: parseAsString.withDefault(""),
      author: parseAsString.withDefault(""),
    },
    { history: "replace", shallow: true },
  );
  const params = useMemo(
    () => ({
      q: f.q || null,
      year: f.year ?? null,
      type: f.type || null,
      area: f.area || null,
      author: f.author || null,
    }),
    [f],
  );
  const pristine = !f.q && !f.year && !f.type && !f.area && !f.author;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <SearchInput
          value={f.q}
          onChange={(q) => void setF({ q })}
          placeholder="Search title, author or venue"
          className="w-full lg:max-w-md"
        />
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] gap-2 sm:flex">
          <Select
            value={f.year ? String(f.year) : "all"}
            onValueChange={(v) => void setF({ year: v === "all" ? null : Number(v) })}
          >
            <SelectTrigger className="w-full sm:w-32" aria-label="Year">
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
            <SelectTrigger className="w-full sm:w-56" aria-label="Research area">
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
      {f.author ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Showing publications by</span>
          <span className="bg-accent text-accent-foreground inline-flex items-center gap-1.5 rounded-full py-0.5 pl-3 pr-1 font-medium">
            {authorName ?? "this author"}
            <button
              type="button"
              onClick={() => void setF({ author: "" })}
              className="hover:bg-background/60 inline-flex size-7 items-center justify-center rounded-full text-xs"
              aria-label="Clear author filter"
            >
              ✕
            </button>
          </span>
        </div>
      ) : null}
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
        columns={columns}
        rowHref={hrefFor}
        gridLabel="List"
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
