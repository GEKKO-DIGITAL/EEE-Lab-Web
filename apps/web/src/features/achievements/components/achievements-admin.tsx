"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Star, Trash2 } from "lucide-react";

import { ACHIEVEMENT_KIND_LABEL, type AchievementKind } from "@eee/schemas";

import { AdminTable } from "@/components/admin/admin-table";
import { ConfirmAction } from "@/components/admin/confirm-action";
import type { ColumnDef } from "@/components/admin/data-table";
import { StatusPill } from "@/components/shared/status-pill";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { deleteAchievementAction } from "@/features/achievements/actions";
import { joinNames } from "@/lib/format";
import { keys } from "@/lib/query/keys";
import { cn } from "@/lib/utils";
import type { AchievementAdminRow } from "@/app/api/admin/achievements/route";

const KIND_BADGE: Record<AchievementKind, string> = {
  award: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  grant: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  competition: "border-copper/35 bg-copper/10 text-copper",
  scholarship: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  recognition: "border-primary/30 bg-primary/10 text-primary",
};

export function AchievementsAdmin() {
  const router = useRouter();
  const params = useMemo(() => ({}), []);
  const columns = useMemo<ColumnDef<AchievementAdminRow, unknown>[]>(
    () => [
      {
        id: "title",
        header: "Achievement",
        accessorFn: (r) => r.title,
        cell: ({ row }) => (
          <div className="min-w-0 max-w-[12rem] sm:max-w-md md:max-w-xl">
            <p className="flex items-center gap-1.5 font-medium">
              {row.original.featured ? (
                <Star
                  className="fill-warning text-warning size-3.5 shrink-0"
                  aria-label="Featured on landing page"
                />
              ) : null}
              <span className="truncate">{row.original.title}</span>
            </p>
            <p className="text-muted-foreground truncate text-xs">
              {row.original.awardedBy ? row.original.awardedBy : "MRSL"} ·{" "}
              {joinNames(
                row.original.recipients.map((r) => r.name),
                2,
              ) || "Lab-wide"}
            </p>
          </div>
        ),
      },
      {
        id: "kind",
        header: "Category",
        accessorFn: (r) => r.kind,
        cell: ({ row }) => (
          <Badge
            variant="outline"
            className={cn(
              "num h-5 rounded px-1.5 text-[10px] uppercase tracking-wider",
              KIND_BADGE[row.original.kind],
            )}
          >
            {ACHIEVEMENT_KIND_LABEL[row.original.kind]}
          </Badge>
        ),
        meta: { className: "hidden md:table-cell" },
      },
      {
        id: "year",
        header: "Year",
        accessorFn: (r) => r.year,
        cell: ({ row }) => <span className="num">{row.original.year}</span>,
        meta: { className: "hidden sm:table-cell" },
      },
      {
        id: "status",
        header: "Status",
        accessorFn: (r) => r.status,
        cell: ({ row }) => <StatusPill status={row.original.status} />,
      },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        meta: { align: "right" as const },
        cell: ({ row }) => (
          <div className="flex justify-end gap-1">
            <Button variant="ghost" size="icon-sm" asChild aria-label="Edit" data-no-row>
              <Link href={`/portal/admin/achievements/${row.original.id}/edit`}>
                <Pencil className="size-4" />
              </Link>
            </Button>
            <ConfirmAction
              action={() => deleteAchievementAction({ id: row.original.id })}
              title="Delete this achievement?"
              confirmLabel="Delete"
              successMessage="Deleted"
              invalidate={[["admin", "table", "achievements"]]}
              variant="ghost"
              size="icon-sm"
            >
              <Trash2 className="text-muted-foreground size-4" />
            </ConfirmAction>
          </div>
        ),
      },
    ],
    [],
  );

  return (
    <AdminTable<AchievementAdminRow>
      queryKey={keys.admin.table("achievements", params)}
      path="/api/admin/achievements"
      params={params}
      columns={columns}
      onRowClick={(r) => router.push(`/portal/admin/achievements/${r.id}/edit`)}
      emptyMessage="No achievements recorded yet."
      toolbar={
        <div className="flex justify-end">
          <Button asChild className="press">
            <Link href="/portal/admin/achievements/new">
              <Plus className="size-4" /> Add achievement
            </Link>
          </Button>
        </div>
      }
    />
  );
}
