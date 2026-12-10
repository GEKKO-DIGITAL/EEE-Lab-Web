"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Newspaper, Pin } from "lucide-react";
import { parseAsString, useQueryStates } from "nuqs";

import { newsKind, type NewsPublic, type Page } from "@eee/schemas";

import type { ColumnDef } from "@/components/admin/data-table";
import { NewsCard } from "@/components/cards/news-card";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterChips } from "@/components/shared/filter-chips";
import { PagedList } from "@/components/shared/paged-list";
import { CardGridSkeleton } from "@/components/shared/skeletons";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/format";
import { keys } from "@/lib/query/keys";

const KIND_LABEL: Record<NewsPublic["kind"], string> = {
  news: "News",
  notice: "Notices",
  announcement: "Announcements",
  achievement: "Achievements",
};

export function NewsBrowser({
  initialPage,
  hrefBase = "/news",
  showAudience = false,
}: {
  initialPage: Page<NewsPublic>;
  hrefBase?: string;
  showAudience?: boolean;
}) {
  const [f, setF] = useQueryStates(
    { kind: parseAsString.withDefault(""), audience: parseAsString.withDefault("") },
    { history: "replace", shallow: true },
  );
  const params = useMemo(() => ({ kind: f.kind || null, audience: f.audience || null }), [f]);
  const pristine = !f.kind && !f.audience;

  const columns = useMemo<ColumnDef<NewsPublic, unknown>[]>(
    () => [
      {
        id: "title",
        header: "Title",
        cell: ({ row }) => (
          <Link
            href={`${hrefBase}/${row.original.slug}`}
            className="hover:text-primary flex min-w-0 max-w-[11rem] items-center gap-1.5 font-medium sm:max-w-md md:max-w-xl"
          >
            {row.original.pinned ? <Pin className="text-copper size-3.5 shrink-0" /> : null}
            <span className="truncate">{row.original.title}</span>
          </Link>
        ),
      },
      {
        id: "kind",
        header: "Kind",
        cell: ({ row }) => (
          <Badge
            variant="outline"
            className="num h-5 rounded px-1.5 text-[10px] uppercase tracking-wider"
          >
            {row.original.kind}
          </Badge>
        ),
        meta: { className: "hidden sm:table-cell" },
      },
      ...(showAudience
        ? [
            {
              id: "audience",
              header: "Audience",
              cell: ({ row }) => <span className="capitalize">{row.original.audience}</span>,
              meta: { className: "hidden md:table-cell" },
            } satisfies ColumnDef<NewsPublic, unknown>,
          ]
        : []),
      {
        id: "published",
        header: "Published",
        cell: ({ row }) => (
          <span className="num text-muted-foreground whitespace-nowrap text-xs">
            {formatDate(row.original.publishedAt)}
          </span>
        ),
      },
      {
        id: "author",
        header: "Author",
        cell: ({ row }) => (
          <span className="text-muted-foreground">{row.original.authorName ?? ""}</span>
        ),
        meta: { className: "hidden lg:table-cell" },
      },
    ],
    [hrefBase, showAudience],
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        <FilterChips
          ariaLabel="Kind"
          value={f.kind}
          onChange={(kind) => void setF({ kind })}
          options={newsKind.options.map((k) => ({ value: k, label: KIND_LABEL[k] }))}
          allLabel="Everything"
        />
        {showAudience ? (
          <FilterChips
            ariaLabel="Audience"
            value={f.audience}
            onChange={(audience) => void setF({ audience })}
            options={[
              { value: "public", label: "Public" },
              { value: "members", label: "Members" },
              { value: "students", label: "Students" },
              { value: "alumni", label: "Alumni" },
            ]}
            allLabel="All audiences"
          />
        ) : null}
      </div>
      <PagedList<NewsPublic>
        queryKey={keys.news.list(params)}
        path="/api/news"
        params={params}
        initialPage={initialPage}
        pristine={pristine}
        columns={columns}
        rowHref={(n) => `${hrefBase}/${n.slug}`}
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4"
        renderItem={(n) => <NewsCard key={n.id} item={n} href={`${hrefBase}/${n.slug}`} />}
        skeleton={<CardGridSkeleton count={6} />}
        empty={
          <EmptyState
            icon={Newspaper}
            title="Nothing here yet"
            description="New posts appear as soon as they're published."
          />
        }
      />
    </div>
  );
}
