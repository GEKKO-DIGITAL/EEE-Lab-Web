"use client";

import { useMemo } from "react";
import { parseAsString, useQueryStates } from "nuqs";

import { ROLE_LABEL } from "@eee/rbac";

import { AdminTable } from "@/components/admin/admin-table";
import type { ColumnDef } from "@/components/admin/data-table";
import { FilterChips } from "@/components/shared/filter-chips";
import { StatusPill } from "@/components/shared/status-pill";
import { formatDate, formatTime } from "@/lib/format";
import { keys } from "@/lib/query/keys";
import type { AuditRow } from "@/app/api/admin/audit/route";

const AREAS = [
  { value: "registration", label: "Registrations" },
  { value: "account", label: "Accounts" },
  { value: "invite", label: "Invites" },
  { value: "person", label: "People" },
  { value: "paper", label: "Papers" },
  { value: "event", label: "Events" },
  { value: "news", label: "News" },
  { value: "project", label: "Projects" },
  { value: "opportunity", label: "Opportunities" },
  { value: "inbox", label: "Inbox" },
  { value: "settings", label: "Settings" },
] as const;

const TONE: Record<string, string> = {
  approve: "approved",
  publish: "published",
  create: "submitted",
  reject: "rejected",
  delete: "rejected",
  suspend: "suspended",
  revoke: "rejected",
  archive: "archived",
};

function verbOf(action: string) {
  return action.split(".")[1] ?? action;
}

export function ActivityTable() {
  const [filters, setFilters] = useQueryStates({
    area: parseAsString.withDefault(""),
    action: parseAsString.withDefault(""),
  });
  const params = useMemo(
    () => ({ action: filters.action || null, area: filters.area || null }),
    [filters],
  );

  const columns = useMemo<ColumnDef<AuditRow, unknown>[]>(
    () => [
      {
        id: "at",
        header: "When",
        accessorFn: (r) => r.at,
        cell: ({ row }) => (
          <span className="num text-muted-foreground whitespace-nowrap text-xs">
            {formatDate(row.original.at)} · {formatTime(row.original.at)}
          </span>
        ),
        meta: { className: "hidden md:table-cell" },
      },
      {
        id: "actor",
        header: "Who",
        accessorFn: (r) => r.actorName,
        cell: ({ row }) => (
          <div className="min-w-0 max-w-[11rem] sm:max-w-none">
            <p className="truncate font-medium">{row.original.actorName}</p>
            <p className="text-muted-foreground text-xs">{ROLE_LABEL[row.original.actorRole]}</p>
          </div>
        ),
      },
      {
        id: "action",
        header: "Action",
        accessorFn: (r) => r.action,
        cell: ({ row }) => {
          const verb = verbOf(row.original.action);
          const tone = Object.entries(TONE).find(([k]) => verb.startsWith(k))?.[1] ?? "draft";
          return <StatusPill status={tone} label={verb.replace(/-/g, " ")} />;
        },
      },
      {
        id: "target",
        header: "Target",
        enableSorting: false,
        cell: ({ row }) => (
          <div className="min-w-0 max-w-[12rem] lg:max-w-xs">
            <p className="truncate">
              {row.original.targetLabel ?? <span className="text-muted-foreground">—</span>}
            </p>
            <p className="text-muted-foreground text-xs capitalize">{row.original.targetType}</p>
          </div>
        ),
        meta: { className: "hidden sm:table-cell" },
      },
      {
        id: "diff",
        header: "Details",
        enableSorting: false,
        meta: { className: "hidden lg:table-cell max-w-xs" },
        cell: ({ row }) => <DiffSummary diff={row.original.diff} />,
      },
    ],
    [],
  );

  return (
    <AdminTable<AuditRow>
      queryKey={keys.admin.audit(params)}
      path="/api/admin/audit"
      params={params}
      columns={columns}
      dense
      emptyMessage="No activity recorded yet."
      toolbar={
        <FilterChips
          value={filters.area}
          onChange={(v) => void setFilters({ area: v || null, action: null })}
          options={AREAS.map((a) => ({ value: a.value, label: a.label }))}
          allLabel="Everything"
        />
      }
    />
  );
}

function DiffSummary({ diff }: { diff: Record<string, unknown> | null }) {
  if (!diff) return <span className="text-muted-foreground text-xs">—</span>;
  const parts = Object.entries(diff)
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .slice(0, 4)
    .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`);
  return (
    <span className="text-muted-foreground line-clamp-2 whitespace-normal text-xs">
      {parts.join(" · ") || "—"}
    </span>
  );
}
