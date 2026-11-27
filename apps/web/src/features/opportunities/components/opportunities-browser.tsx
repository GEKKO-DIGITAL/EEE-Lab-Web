"use client";

import { useMemo } from "react";
import { Briefcase } from "lucide-react";
import { parseAsString, useQueryStates } from "nuqs";

import {
  OPPORTUNITY_KIND_LABEL,
  opportunityKind,
  type OpportunityPublic,
  type Page,
} from "@eee/schemas";

import { OpportunityCard } from "@/components/cards/opportunity-card";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterChips } from "@/components/shared/filter-chips";
import { PagedList } from "@/components/shared/paged-list";
import { CardGridSkeleton } from "@/components/shared/skeletons";
import { keys } from "@/lib/query/keys";

const PAGE_SIZE = 12;

export function OpportunitiesBrowser({ initialPage }: { initialPage: Page<OpportunityPublic> }) {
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
        options={opportunityKind.options.map((k) => ({
          value: k,
          label: OPPORTUNITY_KIND_LABEL[k],
        }))}
        allLabel="All"
      />
      <PagedList<OpportunityPublic>
        queryKey={keys.opportunities.list(params)}
        path="/api/opportunities"
        params={params}
        initialPage={initialPage}
        pristine={!f.kind}
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
        renderItem={(o) => (
          <OpportunityCard key={o.id} item={o} href={`/portal/opportunities/${o.id}`} />
        )}
        skeleton={<CardGridSkeleton count={6} />}
        empty={
          <EmptyState
            icon={Briefcase}
            title="Nothing open right now"
            description="New postings from alumni, faculty and partners appear here."
          />
        }
      />
    </div>
  );
}
