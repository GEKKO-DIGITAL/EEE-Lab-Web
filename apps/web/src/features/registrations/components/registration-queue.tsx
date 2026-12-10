"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Check,
  ExternalLink,
  Eye,
  FileText,
  Loader2,
  Paperclip,
  UserCheck,
  UserPlus,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { ENABLED_MEMBER_ROLES, ROLE_LABEL, type MemberRole } from "@eee/rbac";
import { deriveGraduationYearFromSignUp, MAX_YEAR, MIN_YEAR, yearSchema } from "@eee/schemas";

import { EmptyState } from "@/components/shared/empty-state";
import { PaginationBar } from "@/components/shared/pagination-bar";
import { PersonPicker, type PickedPerson } from "@/components/shared/person-picker";
import { RowListSkeleton } from "@/components/shared/skeletons";
import { ProfileIcon, profileKindOf } from "@/components/eee/profile-icon";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  approveRegistrationAction,
  rejectRegistrationAction,
} from "@/features/registrations/actions";
import type { RegistrationRow } from "@/features/registrations/service";
import { usePageSize } from "@/hooks/use-list-state";
import { usePager } from "@/hooks/use-pager";
import { formatRelative } from "@/lib/format";
import { keys } from "@/lib/query/keys";
import { cn } from "@/lib/utils";

const NO_FILTERS = {};

export function RegistrationQueue({ focus }: { focus?: string | null }) {
  const [pageSize, setPageSize] = usePageSize();
  const pager = usePager<RegistrationRow>({
    queryKey: keys.admin.registrations({}),
    path: "/api/admin/registrations",
    params: NO_FILTERS,
    pageSize,
  });
  const rows = pager.items;
  const [active, setActive] = useState<{
    row: RegistrationRow;
    mode: "review" | "approve" | "reject";
  } | null>(null);

  if (pager.isPending) return <RowListSkeleton count={5} />;
  if (rows.length === 0 && !pager.hasPrev)
    return (
      <EmptyState
        icon={UserCheck}
        title="Queue is clear"
        description="New sign-ups appear here for approval. Approved members get portal access immediately."
      />
    );

  return (
    <div className="flex flex-col gap-4">
      <Card
        aria-busy={pager.isFetching || undefined}
        className={cn(pager.isPlaceholderData && "opacity-60 transition-opacity")}
      >
        <CardContent className="divide-y p-0">
          {rows.map((r) => (
            <div
              key={r.uid}
              id={`req-${r.uid}`}
              className={cn(
                "flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center",
                focus === r.uid && "bg-primary/5",
              )}
            >
              <ProfileIcon kind={profileKindOf(r.requestedRole)} size="md" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{r.displayName}</p>
                <p className="text-muted-foreground truncate text-xs">
                  {r.email} · requested{" "}
                  <span className="text-foreground font-medium">{r.requestedRole ?? "—"}</span>
                  {r.requestedStudentId ? (
                    <>
                      {" "}
                      · ID <span className="num text-foreground">{r.requestedStudentId}</span>
                    </>
                  ) : null}
                  {r.requestedBatch ? <> · Batch {r.requestedBatch}</> : null}
                  {r.requestedGraduationYear ? (
                    <>
                      {" "}
                      · Grad{" "}
                      <span className="num text-foreground">{r.requestedGraduationYear}</span>
                    </>
                  ) : null}{" "}
                  · {formatRelative(r.createdAt)}
                </p>
                {r.note ? (
                  <p className="text-muted-foreground mt-1 line-clamp-2 text-xs italic">
                    “{r.note}”
                  </p>
                ) : null}
                {r.suggested ? (
                  <p className="text-success mt-1 flex items-center gap-1 text-xs">
                    <Check className="size-3" /> Matches directory profile {r.suggested.name}
                  </p>
                ) : null}
                {r.idTaken ? (
                  <p className="text-warning mt-1 flex items-center gap-1 text-xs">
                    <AlertTriangle className="size-3" /> This student ID already belongs to another
                    account
                  </p>
                ) : null}
                {r.proof ? (
                  <p className="text-primary mt-1 flex min-w-0 items-center gap-1 text-xs">
                    <Paperclip className="size-3 shrink-0" /> Proof attached ·{" "}
                    <span className="num truncate">{r.proof.name}</span>
                  </p>
                ) : (
                  <p className="text-muted-foreground mt-1 text-xs">No proof uploaded</p>
                )}
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setActive({ row: r, mode: "review" })}
                >
                  <Eye className="size-4" /> Review
                </Button>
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
                  <UserCheck className="size-4" /> Approve
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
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
      {active?.mode === "review" ? (
        <ReviewDialog
          row={active.row}
          onClose={() => setActive(null)}
          onDecide={(mode) => setActive({ row: active.row, mode })}
        />
      ) : null}
      {active?.mode === "approve" ? (
        <ApproveDialog row={active.row} onClose={() => setActive(null)} />
      ) : null}
      {active?.mode === "reject" ? (
        <RejectDialog row={active.row} onClose={() => setActive(null)} />
      ) : null}
    </div>
  );
}

function useDone() {
  const qc = useQueryClient();
  const router = useRouter();
  return () => {
    void qc.invalidateQueries({ queryKey: ["admin", "registrations"] });
    void qc.invalidateQueries({ queryKey: ["admin", "accounts"] });
    router.refresh();
  };
}

function ApproveDialog({ row, onClose }: { row: RegistrationRow; onClose: () => void }) {
  const done = useDone();
  const [pending, start] = useTransition();
  const [role, setRole] = useState<MemberRole>(
    (row.requestedRole as MemberRole | null) ?? "student",
  );
  const defaultYearFor = (r: MemberRole): string => {
    if (r === "teacher") return "";
    const year =
      r === row.requestedRole && row.requestedGraduationYear !== null
        ? row.requestedGraduationYear
        : deriveGraduationYearFromSignUp({
            requestedRole: r,
            requestedStudentId: row.requestedStudentId,
            requestedBatch: row.requestedBatch,
          });
    return year ? String(year) : "";
  };
  const [graduationYear, setGraduationYear] = useState(() => defaultYearFor(role));
  /** The year is role-specific (expected vs actual), so re-derive it whenever the role changes. */
  function changeRole(next: MemberRole) {
    setRole(next);
    setGraduationYear(defaultYearFor(next));
  }
  const [mode, setMode] = useState<"existing" | "create" | "none">(
    row.suggested ? "existing" : "create",
  );
  const [picked, setPicked] = useState<PickedPerson[]>(row.suggested ? [row.suggested] : []);
  const pickerType = role === "teacher" ? "teacher" : role;

  function submit() {
    if (mode === "existing" && picked.length === 0)
      return toast.error("Pick a profile to link, or create a new one.");
    const trimmedYear = graduationYear.trim();
    let parsedGradYear: number | null | undefined;
    // With "Skip for now" the year field is hidden, so it is neither validated nor overridden.
    if (role !== "teacher" && mode !== "none" && trimmedYear) {
      if (!/^\d{4}$/.test(trimmedYear)) {
        return toast.error("Enter a 4-digit graduation year.");
      }
      const checked = yearSchema.safeParse(trimmedYear);
      if (!checked.success) {
        return toast.error(`Graduation year must be between ${MIN_YEAR} and ${MAX_YEAR}.`);
      }
      parsedGradYear = checked.data;
    } else if (role !== "teacher" && mode !== "none") {
      parsedGradYear = null;
    }
    start(async () => {
      const res = await approveRegistrationAction({
        uid: row.uid,
        role,
        graduationYear: parsedGradYear,
        link: mode === "existing" ? { mode, personId: picked[0]!.id } : { mode },
      });
      if (res.ok) {
        toast.success(`${row.displayName} approved as ${ROLE_LABEL[role].toLowerCase()}`);
        done();
        onClose();
      } else toast.error(res.error.title, { description: res.error.description });
    });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Approve {row.displayName}</DialogTitle>
          <DialogDescription>
            Choose their role and connect the account to a directory profile so their name, ID and
            batch show correctly.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-1.5">
            <Label>Role</Label>
            <Select value={role} onValueChange={(v) => changeRole(v as MemberRole)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ENABLED_MEMBER_ROLES.map((r) => (
                  <SelectItem key={r} value={r}>
                    {ROLE_LABEL[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {role !== "teacher" && mode !== "none" ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="approve-grad-year">
                {role === "alumni" ? "Graduation year" : "Expected graduation year"}
              </Label>
              <Input
                id="approve-grad-year"
                className="num"
                inputMode="numeric"
                maxLength={4}
                placeholder={role === "alumni" ? "2022" : "2026"}
                value={graduationYear}
                onChange={(e) => setGraduationYear(e.target.value)}
              />
              <p className="text-muted-foreground text-xs">
                {role === "student"
                  ? "Used by the scheduled job to transition the student to Alumni automatically."
                  : "Shown on their public Alumni profile."}
              </p>
            </div>
          ) : null}
          <div className="flex flex-col gap-2">
            <Label>Directory profile</Label>
            <div className="grid gap-2 sm:grid-cols-3">
              {(
                [
                  ["existing", "Link existing", UserCheck],
                  ["create", "Create new", UserPlus],
                  ["none", "Skip for now", X],
                ] as const
              ).map(([m, label, Icon]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={cn(
                    "flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors",
                    mode === m ? "border-primary bg-primary/5" : "hover:bg-accent/50",
                  )}
                >
                  <Icon className="text-muted-foreground size-4" /> {label}
                </button>
              ))}
            </div>
            {mode === "existing" ? (
              <PersonPicker
                type={pickerType}
                value={picked}
                onChange={setPicked}
                placeholder="Search by name or student ID"
              />
            ) : null}
            {mode === "create" ? (
              <p className="text-muted-foreground text-xs">
                A new {ROLE_LABEL[role].toLowerCase()} profile will be created from their request
                {row.requestedStudentId
                  ? ` (ID ${row.requestedStudentId}${row.requestedBatch ? `, batch ${row.requestedBatch}` : ""})`
                  : ""}
                . You can edit it afterwards under People.
              </p>
            ) : null}
            {mode === "none" ? (
              <p className="text-muted-foreground text-xs">
                They can sign in, but won't have a public profile until you link one from Accounts.
              </p>
            ) : null}
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending} className="press">
            {pending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <UserCheck className="size-4" />
            )}{" "}
            Approve
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RejectDialog({ row, onClose }: { row: RegistrationRow; onClose: () => void }) {
  const done = useDone();
  const [pending, start] = useTransition();
  const [reason, setReason] = useState("");
  function submit() {
    start(async () => {
      const res = await rejectRegistrationAction({ uid: row.uid, reason });
      if (res.ok) {
        toast.success("Request declined");
        done();
        onClose();
      } else toast.error(res.error.title, { description: res.error.description });
    });
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Decline {row.displayName}?</DialogTitle>
          <DialogDescription>
            They keep their sign-in but won't get portal access. You can approve them later from
            Accounts.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="reject-reason">Internal note (optional)</Label>
          <Textarea
            id="reject-reason"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={600}
            placeholder="e.g. ID not found in batch list"
          />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={submit} disabled={pending}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : <X className="size-4" />}{" "}
            Decline
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function formatBytes(n: number) {
  return n < 1024 * 1024
    ? `${Math.max(1, Math.round(n / 1024))} KB`
    : `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words font-medium">{children}</dd>
    </>
  );
}

/** Everything the applicant submitted, in one place, so the decision is quick and informed. */
function ReviewDialog({
  row,
  onClose,
  onDecide,
}: {
  row: RegistrationRow;
  onClose: () => void;
  onDecide: (mode: "approve" | "reject") => void;
}) {
  const proofUrl = `/api/admin/registrations/proof?uid=${encodeURIComponent(row.uid)}`;
  const isPdf = row.proof?.contentType === "application/pdf";
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{row.displayName}</DialogTitle>
          <DialogDescription>
            Check these details and the proof against department records, then approve or decline.
          </DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-1 gap-x-4 gap-y-2.5 text-sm sm:grid-cols-[7.5rem_1fr]">
          <Detail label="Email">{row.email}</Detail>
          <Detail label="Requested as">
            <span className="capitalize">{row.requestedRole ?? "—"}</span>
          </Detail>
          <Detail label="Student ID">
            <span className="num">{row.requestedStudentId ?? "—"}</span>
          </Detail>
          <Detail label="Batch">
            <span className="num">{row.requestedBatch ?? "—"}</span>
          </Detail>
          <Detail label={row.requestedRole === "alumni" ? "Graduation year" : "Expected grad"}>
            <span className="num">{row.requestedGraduationYear ?? "—"}</span>
          </Detail>
          <Detail label="Submitted">{formatRelative(row.createdAt)}</Detail>
          <Detail label="Note">
            {row.note ? (
              <span className="whitespace-pre-wrap font-normal italic">“{row.note}”</span>
            ) : (
              <span className="text-muted-foreground font-normal">None</span>
            )}
          </Detail>
          <Detail label="Directory">
            {row.suggested ? (
              <span className="text-success inline-flex items-start gap-1">
                <Check className="mt-0.5 size-3.5 shrink-0" />
                <span>
                  {row.suggested.name}
                  {row.suggested.sub ? (
                    <span className="text-muted-foreground block text-xs font-normal">
                      {row.suggested.sub}
                    </span>
                  ) : null}
                </span>
              </span>
            ) : row.idTaken ? (
              <span className="text-warning inline-flex items-start gap-1">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                This ID already belongs to another account
              </span>
            ) : (
              <span className="text-muted-foreground font-normal">No profile with this ID</span>
            )}
          </Detail>
        </dl>
        <section className="flex flex-col gap-2" aria-label="Proof">
          <h3 className="text-muted-foreground text-xs font-semibold uppercase tracking-wide">
            Proof
          </h3>
          {row.proof ? (
            isPdf ? (
              <div className="flex items-center gap-3 rounded-lg border p-3">
                <FileText className="text-primary size-8 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="num truncate text-sm font-medium">{row.proof.name}</p>
                  <p className="text-muted-foreground text-xs">
                    PDF · {formatBytes(row.proof.size)} · uploaded{" "}
                    {formatRelative(row.proof.uploadedAt)}
                  </p>
                </div>
                <Button variant="outline" size="sm" asChild>
                  <a href={proofUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="size-4" /> Open
                  </a>
                </Button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <a href={proofUrl} target="_blank" rel="noopener noreferrer" className="block">
                  {/* Private, server-streamed proof; next/image would only add an optimiser hop. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={proofUrl}
                    alt={`Proof submitted by ${row.displayName}`}
                    className="bg-muted max-h-80 w-full rounded-lg border object-contain"
                  />
                </a>
                <p className="text-muted-foreground text-xs">
                  <span className="num">{row.proof.name}</span> · {formatBytes(row.proof.size)} ·
                  uploaded {formatRelative(row.proof.uploadedAt)} · click to open full size
                </p>
              </div>
            )
          ) : (
            <p className="text-muted-foreground rounded-lg border border-dashed p-3 text-sm">
              {row.displayName} did not upload a proof. Match the details against department
              records, or decline with a note so they can contact the office.
            </p>
          )}
        </section>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
          <Button variant="outline" onClick={() => onDecide("reject")}>
            <X className="size-4" /> Decline
          </Button>
          <Button className="press" onClick={() => onDecide("approve")}>
            <UserCheck className="size-4" /> Approve
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
