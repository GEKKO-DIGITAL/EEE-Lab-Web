"use client";

import { useMemo } from "react";
import { Award } from "lucide-react";
import { parseAsString, useQueryStates } from "nuqs";

import {
  ACHIEVEMENT_KIND_LABEL,
  achievementKind,
  type AchievementPublic,
  type Page,
} from "@eee/schemas";

import { AchievementItem } from "@/components/cards/achievement-item";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterChips } from "@/components/shared/filter-chips";
import { PagedList } from "@/components/shared/paged-list";
import { RowListSkeleton } from "@/components/shared/skeletons";

const PAGE_SIZE = 20;

export function AchievementsBrowser({ initialPage }: { initialPage: Page<AchievementPublic> }) {
  const [f, setF] = useQueryStates(
    { kind: parseAsString.withDefault("") },
    { history: "replace", shallow: true },
  );
  const params = useMemo(() => ({ kind: f.kind || null, limit: PAGE_SIZE }), [f.kind]);

  return (
    <div className="flex flex-col gap-5">
      <FilterChips
        ariaLabel="Kind"
        value={f.kind}
        onChange={(kind) => void setF({ kind })}
        options={achievementKind.options.map((k) => ({
          value: k,
          label: ACHIEVEMENT_KIND_LABEL[k],
        }))}
        allLabel="All"
      />
      <PagedList<AchievementPublic>
        queryKey={["achievements", "list", params]}
        path="/api/achievements"
        params={params}
        initialPage={initialPage}
        pristine={!f.kind}
        as="ul"
        className="bg-card rounded-xl border px-5"
        renderItem={(a) => <AchievementItem key={a.id} item={a} />}
        skeleton={<RowListSkeleton count={8} />}
        empty={<EmptyState icon={Award} title="Nothing in this category yet" />}
      />
    </div>
  );
}
