"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, UserCheck, UserPlus, X } from "lucide-react";
import { toast } from "sonner";

import { MEMBER_ROLES, ROLE_LABEL, type MemberRole } from "@eee/rbac";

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
  const [active, setActive] = useState<{ row: RegistrationRow; mode: "approve" | "reject" } | null>(
    null,
  );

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
      <Card>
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
                  {r.requestedBatch ? <> · Batch {r.requestedBatch}</> : null} ·{" "}
                  {formatRelative(r.createdAt)}
                </p>
                {r.note ? (
                  <p className="text-muted-foreground mt-1 line-clamp-2 text-xs italic">
                    “{r.note}”
                  </p>
                ) : null}
                {r.suggested ? (
                  <p className="text-success mt-1 inline-flex items-center gap-1 text-xs">
                    <Check className="size-3" /> Matches directory profile {r.suggested.name}
                  </p>
                ) : null}
              </div>
              <div className="flex shrink-0 gap-2">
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
  const [mode, setMode] = useState<"existing" | "create" | "none">(
    row.suggested ? "existing" : "create",
  );
  const [picked, setPicked] = useState<PickedPerson[]>(row.suggested ? [row.suggested] : []);
  const pickerType = role === "teacher" ? "teacher" : role;

  function submit() {
    if (mode === "existing" && picked.length === 0)
      return toast.error("Pick a profile to link, or create a new one.");
    start(async () => {
      const res = await approveRegistrationAction({
        uid: row.uid,
        role,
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
            <Select value={role} onValueChange={(v) => setRole(v as MemberRole)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MEMBER_ROLES.map((r) => (
                  <SelectItem key={r} value={r}>
                    {ROLE_LABEL[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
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
