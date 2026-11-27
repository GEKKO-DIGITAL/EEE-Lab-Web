"use client";

import { useMemo } from "react";
import { Newspaper } from "lucide-react";
import { parseAsString, useQueryStates } from "nuqs";

import { newsKind, type NewsPublic, type Page } from "@eee/schemas";

import { NewsCard } from "@/components/cards/news-card";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterChips } from "@/components/shared/filter-chips";
import { PagedList } from "@/components/shared/paged-list";
import { CardGridSkeleton } from "@/components/shared/skeletons";
import { keys } from "@/lib/query/keys";

const PAGE_SIZE = 12;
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
  const params = useMemo(
    () => ({ kind: f.kind || null, audience: f.audience || null, limit: PAGE_SIZE }),
    [f],
  );
  const pristine = !f.kind && !f.audience;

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
