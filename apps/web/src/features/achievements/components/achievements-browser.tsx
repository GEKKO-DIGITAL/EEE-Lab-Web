"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Award } from "lucide-react";
import { parseAsString, useQueryStates } from "nuqs";

import {
  ACHIEVEMENT_KIND_LABEL,
  achievementKind,
  type AchievementPublic,
  type Page,
} from "@eee/schemas";

import type { ColumnDef } from "@/components/admin/data-table";
import { ACHIEVEMENT_KIND_STYLE, AchievementItem } from "@/components/cards/achievement-item";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterChips } from "@/components/shared/filter-chips";
import { PagedList } from "@/components/shared/paged-list";
import { RowListSkeleton } from "@/components/shared/skeletons";
import { Badge } from "@/components/ui/badge";
import { formatCurrencyBDT } from "@/lib/format";
import { cn } from "@/lib/utils";

const columns: ColumnDef<AchievementPublic, unknown>[] = [
  {
    id: "year",
    header: "Year",
    cell: ({ row }) => <span className="num text-muted-foreground">{row.original.year}</span>,
  },
  {
    id: "title",
    header: "Achievement",
    cell: ({ row }) => (
      <div className="min-w-0 max-w-xl">
        <p className="truncate font-medium">{row.original.title}</p>
        {row.original.awardedBy ? (
          <p className="text-muted-foreground truncate text-xs">{row.original.awardedBy}</p>
        ) : null}
      </div>
    ),
  },
  {
    id: "kind",
    header: "Kind",
    cell: ({ row }) => (
      <Badge
        variant="outline"
        className={cn(
          "num h-5 rounded px-1.5 text-[10px] font-semibold uppercase tracking-wider",
          ACHIEVEMENT_KIND_STYLE[row.original.kind].badge,
        )}
      >
        {ACHIEVEMENT_KIND_LABEL[row.original.kind]}
      </Badge>
    ),
  },
  {
    id: "recipients",
    header: "Recipients",
    cell: ({ row }) => (
      <span className="flex max-w-[18rem] flex-wrap gap-x-2 text-sm">
        {row.original.recipients.map((r, i) => (
          <span key={r.personId}>
            {r.slug ? (
              <Link href={`/people/${r.slug}`} className="text-primary font-medium hover:underline">
                {r.name}
              </Link>
            ) : (
              <span className="font-medium">{r.name}</span>
            )}
            {i < row.original.recipients.length - 1 ? "," : ""}
          </span>
        ))}
      </span>
    ),
    meta: { className: "hidden md:table-cell" },
  },
  {
    id: "amount",
    header: "Amount",
    cell: ({ row }) => (
      <span className="num text-muted-foreground whitespace-nowrap text-xs">
        {row.original.amount ? formatCurrencyBDT(row.original.amount) : ""}
      </span>
    ),
    meta: { className: "hidden lg:table-cell" },
  },
];

export function AchievementsBrowser({ initialPage }: { initialPage: Page<AchievementPublic> }) {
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
        columns={columns}
        gridLabel="List"
        as="ul"
        className="bg-card rounded-xl border px-5"
        renderItem={(a) => <AchievementItem key={a.id} item={a} />}
        skeleton={<RowListSkeleton count={8} />}
        empty={<EmptyState icon={Award} title="Nothing in this category yet" />}
      />
    </div>
  );
}
