"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { parseAsStringEnum, useQueryStates } from "nuqs";
import { Check, Loader2, Lock, MoreHorizontal, RotateCcw, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { OPPORTUNITY_KIND_LABEL, opportunityStatus, type OpportunityStatus } from "@eee/schemas";

import { AdminTable } from "@/components/admin/admin-table";
import { ConfirmAction } from "@/components/admin/confirm-action";
import type { ColumnDef } from "@/components/admin/data-table";
import { PublishStatusChips } from "@/components/admin/status-chips";
import { StatusPill } from "@/components/shared/status-pill";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  deleteOpportunityAction,
  moderateOpportunityAction,
} from "@/features/opportunities/admin-actions";
import { formatDate, formatRelative } from "@/lib/format";
import { keys } from "@/lib/query/keys";
import type { OpportunityAdminRow } from "@/app/api/admin/opportunities/route";

const STATUS_OPTIONS = [
  { value: "review", label: "Awaiting review" },
  { value: "published", label: "Live" },
  { value: "closed", label: "Closed" },
  { value: "rejected", label: "Rejected" },
];
const TONE: Record<OpportunityStatus, string> = {
  review: "submitted",
  published: "published",
  closed: "closed",
  rejected: "rejected",
};

export function OpportunitiesAdminTable() {
  const [filters, setFilters] = useQueryStates({
    status: parseAsStringEnum([...opportunityStatus.options]).withDefault("review"),
  });
  const params = useMemo(() => ({ status: filters.status }), [filters]);

  const columns = useMemo<ColumnDef<OpportunityAdminRow, unknown>[]>(
    () => [
      {
        id: "title",
        header: "Posting",
        accessorFn: (r) => r.title,
        cell: ({ row }) => (
          <div className="min-w-0 max-w-[10rem] sm:max-w-xs md:max-w-xl">
            <p className="truncate font-medium">{row.original.title}</p>
            <p className="text-muted-foreground truncate text-xs">
              {row.original.organization} · {OPPORTUNITY_KIND_LABEL[row.original.kind]}
              {row.original.postedBy ? ` · posted by ${row.original.postedBy.name}` : ""}
            </p>
          </div>
        ),
      },
      {
        id: "deadline",
        header: "Deadline",
        accessorFn: (r) => r.deadline,
        cell: ({ row }) => (
          <span className="num text-muted-foreground text-xs">
            {row.original.deadline ? formatDate(row.original.deadline) : "—"}
          </span>
        ),
        meta: { className: "hidden md:table-cell" },
      },
      {
        id: "applicants",
        header: "Applicants",
        accessorFn: (r) => r.applicantCount,
        cell: ({ row }) => <span className="num text-xs">{row.original.applicantCount}</span>,
        meta: { className: "hidden md:table-cell" },
      },
      {
        id: "status",
        header: "Status",
        accessorFn: (r) => r.status,
        cell: ({ row }) => (
          <StatusPill
            status={TONE[row.original.status]}
            label={row.original.status === "review" ? "awaiting review" : row.original.status}
          />
        ),
      },
      {
        id: "created",
        header: "Posted",
        accessorFn: (r) => r.createdAt,
        cell: ({ row }) => (
          <span className="num text-muted-foreground text-xs">
            {formatRelative(row.original.createdAt)}
          </span>
        ),
        meta: { className: "hidden lg:table-cell" },
      },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        meta: { align: "right" as const },
        cell: ({ row }) => <OpportunityRowActions row={row.original} />,
      },
    ],
    [],
  );

  return (
    <AdminTable<OpportunityAdminRow>
      queryKey={keys.admin.table("opportunities", params)}
      path="/api/admin/opportunities"
      params={params}
      columns={columns}
      rowHref={(r) => `/portal/opportunities/${r.id}`}
      emptyMessage={
        filters.status === "review" ? "Nothing waiting for review." : "No postings here."
      }
      toolbar={
        <PublishStatusChips
          value={filters.status}
          onChange={(v) => void setFilters({ status: (v || "review") as OpportunityStatus })}
          options={STATUS_OPTIONS}
        />
      }
    />
  );
}

function OpportunityRowActions({ row: o }: { row: OpportunityAdminRow }) {
  const qc = useQueryClient();
  const router = useRouter();
  const [busyStatus, setBusyStatus] = useState<OpportunityStatus | null>(null);
  const lockRef = useRef(false);
  const busy = busyStatus !== null;

  async function run(status: OpportunityStatus, msg: string) {
    if (lockRef.current) return;
    lockRef.current = true;
    setBusyStatus(status);
    try {
      const r = await moderateOpportunityAction({ id: o.id, status });
      if (r.ok) {
        toast.success(msg);
        void qc.invalidateQueries({ queryKey: ["admin", "table", "opportunities"] });
        router.refresh();
      } else {
        toast.error(r.error.title, { description: r.error.description });
      }
    } catch {
      toast.error("Could not update posting");
    } finally {
      lockRef.current = false;
      setBusyStatus(null);
    }
  }

  return (
    <div className="flex items-center justify-end gap-1">
      {o.status === "review" ? (
        <>
          <Button
            size="sm"
            variant="outline"
            className="hidden sm:inline-flex"
            disabled={busy}
            onClick={() => void run("rejected", "Posting rejected")}
            data-no-row
          >
            {busyStatus === "rejected" ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <X className="size-4" />
            )}{" "}
            Reject
          </Button>
          <Button
            size="sm"
            className="hidden sm:inline-flex"
            disabled={busy}
            onClick={() => void run("published", "Posting is live")}
            data-no-row
          >
            {busyStatus === "published" ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Check className="size-4" />
            )}{" "}
            Approve
          </Button>
        </>
      ) : null}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="More" disabled={busy} data-no-row>
            {busy ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <MoreHorizontal className="size-4" />
            )}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          {o.status === "review" ? (
            <>
              <DropdownMenuItem
                className="sm:hidden"
                disabled={busy}
                onSelect={() => void run("published", "Posting is live")}
              >
                <Check className="size-4" /> Approve
              </DropdownMenuItem>
              <DropdownMenuItem
                className="sm:hidden"
                disabled={busy}
                onSelect={() => void run("rejected", "Posting rejected")}
              >
                <X className="size-4" /> Reject
              </DropdownMenuItem>
            </>
          ) : null}
          {o.status === "published" ? (
            <DropdownMenuItem disabled={busy} onSelect={() => void run("closed", "Posting closed")}>
              <Lock className="size-4" /> Close
            </DropdownMenuItem>
          ) : null}
          {o.status === "closed" || o.status === "rejected" ? (
            <DropdownMenuItem
              disabled={busy}
              onSelect={() => void run("published", "Posting is live again")}
            >
              <RotateCcw className="size-4" /> Reopen
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <ConfirmAction
            action={() => deleteOpportunityAction({ id: o.id })}
            title="Delete this posting?"
            description="Applications recorded against it are removed too."
            confirmLabel="Delete"
            successMessage="Posting deleted"
            invalidate={[["admin", "table", "opportunities"]]}
            variant="ghost"
            size="sm"
            className="text-destructive hover:text-destructive w-full justify-start px-2 font-normal"
          >
            <Trash2 className="size-4" /> Delete
          </ConfirmAction>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
