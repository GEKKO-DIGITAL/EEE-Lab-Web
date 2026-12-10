"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Briefcase } from "lucide-react";
import { parseAsString, useQueryStates } from "nuqs";

import {
  OPPORTUNITY_KIND_LABEL,
  opportunityKind,
  type OpportunityPublic,
  type Page,
} from "@eee/schemas";

import type { ColumnDef } from "@/components/admin/data-table";
import { OpportunityCard } from "@/components/cards/opportunity-card";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterChips } from "@/components/shared/filter-chips";
import { PagedList } from "@/components/shared/paged-list";
import { CardGridSkeleton } from "@/components/shared/skeletons";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/format";
import { keys } from "@/lib/query/keys";

const hrefFor = (o: OpportunityPublic) => `/portal/opportunities/${o.id}`;

const columns: ColumnDef<OpportunityPublic, unknown>[] = [
  {
    id: "title",
    header: "Opportunity",
    cell: ({ row }) => (
      <Link
        href={hrefFor(row.original)}
        className="hover:text-primary block min-w-0 max-w-[11rem] truncate font-medium sm:max-w-md md:max-w-xl"
      >
        {row.original.title}
      </Link>
    ),
  },
  {
    id: "organization",
    header: "Organisation",
    cell: ({ row }) => <span className="text-muted-foreground">{row.original.organization}</span>,
    meta: { className: "hidden sm:table-cell" },
  },
  {
    id: "kind",
    header: "Kind",
    cell: ({ row }) => (
      <Badge variant="outline" className="num text-[10px] uppercase tracking-wider">
        {OPPORTUNITY_KIND_LABEL[row.original.kind]}
      </Badge>
    ),
    meta: { className: "hidden sm:table-cell" },
  },
  {
    id: "where",
    header: "Where",
    cell: ({ row }) => (
      <span className="text-muted-foreground">
        {row.original.isRemote ? "Remote" : (row.original.location ?? "On site")}
      </span>
    ),
    meta: { className: "hidden md:table-cell" },
  },
  {
    id: "deadline",
    header: "Apply by",
    cell: ({ row }) => (
      <span className="num text-muted-foreground whitespace-nowrap text-xs">
        {row.original.deadline ? formatDate(row.original.deadline) : "Open"}
      </span>
    ),
  },
];

export function OpportunitiesBrowser({ initialPage }: { initialPage: Page<OpportunityPublic> }) {
  const [f, setF] = useQueryStates(
    { kind: parseAsString.withDefault("") },
    { history: "replace", shallow: true },
  );
  const params = useMemo(() => ({ kind: f.kind || null }), [f.kind]);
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
        columns={columns}
        rowHref={hrefFor}
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
        renderItem={(o) => <OpportunityCard key={o.id} item={o} href={hrefFor(o)} />}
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
