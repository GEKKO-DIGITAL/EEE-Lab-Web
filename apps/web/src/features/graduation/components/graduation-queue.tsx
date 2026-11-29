"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, Check, GraduationCap, Loader2, X } from "lucide-react";
import { toast } from "sonner";

import { ProfileIcon } from "@/components/eee/profile-icon";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusPill } from "@/components/shared/status-pill";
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
import { formatRelative } from "@/lib/format";

export type AdminGraduationRow = {
  personId: string;
  personSlug: string;
  personName: string;
  studentId: string | null;
  batch: string | null;
  currentGraduationYear: number;
  kind: "upgrade" | "extend";
  status: "pending" | "approved" | "rejected" | "auto_completed";
  finalSemester: string | null;
  thesisTitle: string | null;
  supervisorName: string | null;
  currentPosition: string | null;
  currentOrganization: string | null;
  requestedGraduationYear: number | null;
  reason: string | null;
  reviewNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
};

export function GraduationQueue({
  pendingRows,
  historyRows,
}: {
  pendingRows: AdminGraduationRow[];
  historyRows: AdminGraduationRow[];
}) {
  const [tab, setTab] = useState<"pending" | "history">("pending");
  const [active, setActive] = useState<{
    row: AdminGraduationRow;
    mode: "approve" | "reject";
  } | null>(null);
  const rows = tab === "pending" ? pendingRows : historyRows;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant={tab === "pending" ? "default" : "outline"}
          onClick={() => setTab("pending")}
        >
          Pending <span className="num ml-1 opacity-80">{pendingRows.length}</span>
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tab === "history" ? "default" : "outline"}
          onClick={() => setTab("history")}
        >
          Reviewed <span className="num ml-1 opacity-80">{historyRows.length}</span>
        </Button>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title={tab === "pending" ? "No graduation requests waiting" : "No reviewed requests yet"}
          description={
            tab === "pending"
              ? "Students who request an early Alumni upgrade or a year-gap extension appear here. Normal graduations transition automatically via the scheduled job."
              : "Approved, declined, and auto-completed graduation requests appear here for reference."
          }
        />
      ) : (
        <Card>
          <CardContent className="divide-y p-0">
            {rows.map((r) => (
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
                    <span className="bg-muted text-foreground inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium">
                      {r.kind === "upgrade" ? (
                        <>
                          <GraduationCap className="size-3" /> Early Alumni upgrade
                        </>
                      ) : (
                        <>
                          <CalendarClock className="size-3" /> Year-gap extension
                        </>
                      )}
                    </span>
                    {r.status !== "pending" ? <StatusPill status={r.status} /> : null}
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
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setActive({ row: r, mode: "reject" })}
                    >
                      <X className="size-4" /> Decline
                    </Button>
                    <Button
                      size="sm"
                      className="press"
                      onClick={() => setActive({ row: r, mode: "approve" })}
                    >
                      <Check className="size-4" /> Approve
                    </Button>
                  </div>
                ) : null}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {active ? (
        <DecisionDialog row={active.row} mode={active.mode} onClose={() => setActive(null)} />
      ) : null}
    </div>
  );
}

function DecisionDialog({
  row,
  mode,
  onClose,
}: {
  row: AdminGraduationRow;
  mode: "approve" | "reject";
  onClose: () => void;
}) {
  const router = useRouter();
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
      router.refresh();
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
