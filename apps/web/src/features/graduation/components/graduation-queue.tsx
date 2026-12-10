"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Check, GraduationCap, Loader2, X } from "lucide-react";
import { parseAsStringEnum, useQueryState } from "nuqs";
import { toast } from "sonner";

import { AdminTable } from "@/components/admin/admin-table";
import type { ColumnDef } from "@/components/admin/data-table";
import { ProfileIcon } from "@/components/eee/profile-icon";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterChips, type Chip } from "@/components/shared/filter-chips";
import { PaginationBar } from "@/components/shared/pagination-bar";
import { RowListSkeleton } from "@/components/shared/skeletons";
import { StatusPill } from "@/components/shared/status-pill";
import { ViewToggle } from "@/components/shared/view-toggle";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  approveGraduationRequestAction,
  rejectGraduationRequestAction,
} from "@/features/graduation/actions";
import { GRADUATION_LIST_STATUSES, type GraduationListStatus } from "@/features/graduation/params";
import type { AdminGraduationRow } from "@/features/graduation/presenters";
import { usePageSize, useViewMode } from "@/hooks/use-list-state";
import { usePager } from "@/hooks/use-pager";
import { formatRelative } from "@/lib/format";
import { keys } from "@/lib/query/keys";

const STATUS_CHIPS: Chip[] = [
  { value: "pending", label: "Pending" },
  { value: "reviewed", label: "Reviewed" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Declined" },
  { value: "auto_completed", label: "Auto completed" },
];

const KIND_LABEL: Record<AdminGraduationRow["kind"], string> = {
  upgrade: "Early Alumni upgrade",
  extend: "Year-gap extension",
};

export function GraduationQueue() {
  const [status, setStatus] = useQueryState(
    "status",
    parseAsStringEnum<GraduationListStatus>([...GRADUATION_LIST_STATUSES]).withDefault("pending"),
  );
  const [view, setView] = useViewMode("table");
  const [active, setActive] = useState<{
    row: AdminGraduationRow;
    mode: "approve" | "reject";
  } | null>(null);

  const params = useMemo(() => ({ status }), [status]);
  const queryKey = keys.admin.graduations(params);
  const qc = useQueryClient();
  const router = useRouter();
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["admin", "graduations"] });
    router.refresh();
  };

  const toolbar = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <FilterChips
        value={status}
        onChange={(v) => void setStatus(v as GraduationListStatus)}
        options={STATUS_CHIPS}
        allLabel={null}
        ariaLabel="Filter graduation requests by status"
      />
      <ViewToggle value={view} onChange={setView} gridLabel="List" />
    </div>
  );

  const columns = useMemo<ColumnDef<AdminGraduationRow, unknown>[]>(
    () => [
      {
        id: "student",
        header: "Student",
        accessorFn: (r) => r.personName,
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="flex min-w-0 max-w-[10rem] items-center gap-2.5 sm:max-w-xs">
              <ProfileIcon kind="student" size="sm" className="hidden sm:inline-flex" />
              <div className="min-w-0">
                <Link
                  href={`/people/${r.personSlug}`}
                  className="block truncate font-medium hover:underline"
                >
                  {r.personName}
                </Link>
                <p className="num text-muted-foreground truncate text-xs">
                  {r.studentId ? `ID ${r.studentId}` : "No ID"}
                  {r.batch ? ` · Batch ${r.batch}` : ""} · Grad {r.currentGraduationYear}
                </p>
              </div>
            </div>
          );
        },
      },
      {
        id: "kind",
        header: "Request",
        accessorFn: (r) => r.kind,
        cell: ({ row }) => (
          <StatusPill status={row.original.kind} label={KIND_LABEL[row.original.kind]} />
        ),
        meta: { className: "hidden md:table-cell" },
      },
      {
        id: "details",
        header: "Details",
        enableSorting: false,
        cell: ({ row }) => {
          const r = row.original;
          if (r.kind === "upgrade") {
            return (
              <div className="max-w-sm text-xs">
                <p className="truncate font-medium">
                  {r.finalSemester ?? "—"} · {r.thesisTitle ?? "—"}
                </p>
                <p className="text-muted-foreground truncate">
                  Supervisor: {r.supervisorName ?? "—"}
                  {r.currentPosition || r.currentOrganization
                    ? ` · ${[r.currentPosition, r.currentOrganization].filter(Boolean).join(" at ")}`
                    : ""}
                </p>
                {r.reviewNote ? (
                  <p className="text-muted-foreground truncate italic">Note: “{r.reviewNote}”</p>
                ) : null}
              </div>
            );
          }
          return (
            <div className="max-w-sm text-xs">
              <p className="num font-medium">
                {r.currentGraduationYear} → {r.requestedGraduationYear ?? "—"}
              </p>
              <p className="text-muted-foreground line-clamp-2">{r.reason ?? "—"}</p>
              {r.reviewNote ? (
                <p className="text-muted-foreground truncate italic">Note: “{r.reviewNote}”</p>
              ) : null}
            </div>
          );
        },
        meta: { className: "hidden lg:table-cell" },
      },
      {
        id: "status",
        header: "Status",
        accessorFn: (r) => r.status,
        cell: ({ row }) => <StatusPill status={row.original.status} />,
        meta: { className: "hidden sm:table-cell" },
      },
      {
        id: "submitted",
        header: "Submitted",
        accessorFn: (r) => r.createdAt,
        cell: ({ row }) => (
          <span className="num text-muted-foreground text-xs">
            {formatRelative(row.original.createdAt)}
          </span>
        ),
        meta: { className: "hidden sm:table-cell" },
      },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        meta: { align: "right" as const },
        cell: ({ row }) => {
          const r = row.original;
          if (r.status !== "pending") return null;
          return (
            <div className="flex justify-end gap-1.5">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setActive({ row: r, mode: "reject" })}
                aria-label="Decline"
              >
                <X className="size-4" />
                <span className="hidden sm:inline">Decline</span>
              </Button>
              <Button
                size="sm"
                className="press"
                onClick={() => setActive({ row: r, mode: "approve" })}
                aria-label="Approve"
              >
                <Check className="size-4" />
                <span className="hidden sm:inline">Approve</span>
              </Button>
            </div>
          );
        },
      },
    ],
    [],
  );

  const emptyMessage =
    status === "pending"
      ? "No graduation requests waiting for review."
      : "No graduation requests match this status.";

  return (
    <>
      {view === "table" ? (
        <AdminTable<AdminGraduationRow>
          queryKey={queryKey}
          path="/api/admin/graduations"
          params={params}
          columns={columns}
          emptyMessage={emptyMessage}
          toolbar={toolbar}
        />
      ) : (
        <GraduationCardList
          queryKey={queryKey}
          params={params}
          status={status}
          toolbar={toolbar}
          onDecide={(row, mode) => setActive({ row, mode })}
        />
      )}

      {active ? (
        <DecisionDialog
          row={active.row}
          mode={active.mode}
          onDone={refresh}
          onClose={() => setActive(null)}
        />
      ) : null}
    </>
  );
}

function GraduationCardList({
  queryKey,
  params,
  status,
  toolbar,
  onDecide,
}: {
  queryKey: readonly unknown[];
  params: { status: GraduationListStatus };
  status: GraduationListStatus;
  toolbar: React.ReactNode;
  onDecide: (row: AdminGraduationRow, mode: "approve" | "reject") => void;
}) {
  const [pageSize, setPageSize] = usePageSize();
  const pager = usePager<AdminGraduationRow>({
    queryKey,
    path: "/api/admin/graduations",
    params,
    pageSize,
  });

  return (
    <div className="flex flex-col gap-4">
      {toolbar}
      {pager.isPending || (pager.isPlaceholderData && pager.items.length === 0) ? (
        <RowListSkeleton count={5} />
      ) : pager.items.length === 0 && !pager.hasPrev ? (
        <EmptyState
          icon={GraduationCap}
          title={status === "pending" ? "No graduation requests waiting" : "No matching requests"}
          description={
            status === "pending"
              ? "Students who request an early Alumni upgrade or a year-gap extension appear here. Normal graduations transition automatically via the scheduled job."
              : "Approved, declined, and auto-completed graduation requests appear here for reference."
          }
        />
      ) : (
        <Card className={pager.isPlaceholderData ? "opacity-60 transition-opacity" : undefined}>
          <CardContent className="divide-y p-0">
            {pager.items.map((r) => (
              <div
                key={r.personId}
                className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-start"
              >
                <ProfileIcon kind="student" size="md" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/people/${r.personSlug}`}
                      className="truncate font-medium hover:underline"
                    >
                      {r.personName}
                    </Link>
                    <StatusPill status={r.kind} label={KIND_LABEL[r.kind]} />
                    <StatusPill status={r.status} />
                  </div>
                  <p className="num text-muted-foreground mt-0.5 text-xs">
                    {r.studentId ? `ID ${r.studentId} · ` : ""}
                    {r.batch ? `Batch ${r.batch} · ` : ""}
                    Recorded grad {r.currentGraduationYear} · {formatRelative(r.createdAt)}
                  </p>

                  {r.kind === "upgrade" ? (
                    <dl className="mt-2 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-[120px_1fr]">
                      <dt className="text-muted-foreground">Final semester</dt>
                      <dd className="font-medium">{r.finalSemester ?? "—"}</dd>
                      <dt className="text-muted-foreground">Thesis / project</dt>
                      <dd className="font-medium">{r.thesisTitle ?? "—"}</dd>
                      <dt className="text-muted-foreground">Supervisor</dt>
                      <dd className="font-medium">{r.supervisorName ?? "—"}</dd>
                      {r.currentPosition || r.currentOrganization ? (
                        <>
                          <dt className="text-muted-foreground">Current role</dt>
                          <dd>
                            {[r.currentPosition, r.currentOrganization]
                              .filter(Boolean)
                              .join(" at ")}
                          </dd>
                        </>
                      ) : null}
                    </dl>
                  ) : (
                    <dl className="mt-2 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-[120px_1fr]">
                      <dt className="text-muted-foreground">Requested year</dt>
                      <dd className="num font-medium">
                        {r.currentGraduationYear} → {r.requestedGraduationYear ?? "—"}
                      </dd>
                      <dt className="text-muted-foreground">Reason</dt>
                      <dd className="whitespace-pre-wrap">{r.reason ?? "—"}</dd>
                    </dl>
                  )}

                  {r.reviewNote ? (
                    <p className="text-muted-foreground mt-2 text-xs italic">
                      Review note: “{r.reviewNote}”
                    </p>
                  ) : null}
                </div>

                {r.status === "pending" ? (
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => onDecide(r, "reject")}>
                      <X className="size-4" /> Decline
                    </Button>
                    <Button size="sm" className="press" onClick={() => onDecide(r, "approve")}>
                      <Check className="size-4" /> Approve
                    </Button>
                  </div>
                ) : null}
              </div>
            ))}
          </CardContent>
        </Card>
      )}
      {pager.isError ? (
        <p className="text-muted-foreground text-center text-sm">
          We couldn&apos;t load graduation requests. Please try again.
        </p>
      ) : null}
      {pager.items.length > 0 || pager.hasPrev ? (
        <PaginationBar
          pageIndex={pager.pageIndex}
          pageSize={pageSize}
          range={pager.range}
          hasPrev={pager.hasPrev}
          hasNext={pager.hasNext}
          busy={pager.isFetching}
          onPrev={pager.prev}
          onNext={pager.next}
          onPageSize={setPageSize}
        />
      ) : null}
    </div>
  );
}

function DecisionDialog({
  row,
  mode,
  onDone,
  onClose,
}: {
  row: AdminGraduationRow;
  mode: "approve" | "reject";
  onDone: () => void;
  onClose: () => void;
}) {
  const [pending, start] = useTransition();
  const [reviewNote, setReviewNote] = useState("");

  function submit() {
    start(async () => {
      const res =
        mode === "approve"
          ? await approveGraduationRequestAction({ personId: row.personId, reviewNote })
          : await rejectGraduationRequestAction({ personId: row.personId, reviewNote });
      if (!res.ok) {
        toast.error(res.error.title, { description: res.error.description });
        return;
      }
      toast.success(
        mode === "approve"
          ? row.kind === "upgrade"
            ? `${row.personName} transitioned to Alumni`
            : `${row.personName}'s expected graduation updated to ${row.requestedGraduationYear}`
          : "Request declined",
      );
      onDone();
      onClose();
    });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {mode === "approve"
              ? row.kind === "upgrade"
                ? `Transition ${row.personName} to Alumni?`
                : `Extend ${row.personName} to ${row.requestedGraduationYear}?`
              : `Decline ${row.personName}'s request?`}
          </DialogTitle>
          <DialogDescription>
            {mode === "approve"
              ? row.kind === "upgrade"
                ? "Their directory profile and portal role will switch from Student to Alumni immediately."
                : `Their expected graduation year will be updated from ${row.currentGraduationYear} to ${row.requestedGraduationYear} so the nightly job keeps them as a Student.`
              : "Their recorded graduation year stays unchanged and they will see your note in the student portal."}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="grad-review-note">
            Note for the student{" "}
            <span className="text-muted-foreground font-normal">(optional)</span>
          </Label>
          <Textarea
            id="grad-review-note"
            rows={3}
            maxLength={400}
            value={reviewNote}
            onChange={(e) => setReviewNote(e.target.value)}
            placeholder={
              mode === "approve"
                ? "e.g. Verified with supervisor."
                : "e.g. Please confirm your thesis defense date with the office."
            }
          />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button
            variant={mode === "reject" ? "destructive" : "default"}
            onClick={submit}
            disabled={pending}
            className={mode === "approve" ? "press" : undefined}
          >
            {pending ? <Loader2 className="size-4 animate-spin" /> : null}
            {mode === "approve" ? "Confirm approval" : "Decline request"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
