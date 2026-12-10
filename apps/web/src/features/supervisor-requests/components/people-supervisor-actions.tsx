"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  Award,
  Check,
  ExternalLink,
  Loader2,
  MoreHorizontal,
  Star,
  StarOff,
  UserMinus,
  UserPlus,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { PersonPicker, type PickedPerson } from "@/components/shared/person-picker";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { spotlightLimitFor } from "@eee/schemas";
import { setPersonFeaturedAction, setPersonMentorAction } from "@/features/people/admin-actions";
import {
  allocateSupervisorAction,
  clearSupervisorAllocationAction,
  reviewSupervisorRequestAction,
} from "@/features/supervisor-requests/actions";
import { blockClickThrough } from "@/lib/ui/block-click-through";

export type PeopleSupervisorActionRow = {
  id: string;
  slug: string;
  type: string;
  fullName: string;
  featured: boolean;
  mentor: boolean;
  supervisorPersonId: string | null;
  pendingSupervisorRequest: boolean;
  preferredSupervisorId: string | null;
  preferredSupervisorName: string | null;
};

type Mode = "allocate" | "approve" | "reject" | "clear" | null;

export function PeopleSupervisorActions({ row }: { row: PeopleSupervisorActionRow }) {
  const router = useRouter();
  const qc = useQueryClient();
  const [pending, start] = useTransition();
  const [mode, setMode] = useState<Mode>(null);
  const [picked, setPicked] = useState<PickedPerson[]>(
    row.preferredSupervisorId && row.preferredSupervisorName
      ? [{ id: row.preferredSupervisorId, name: row.preferredSupervisorName }]
      : [],
  );
  const [note, setNote] = useState("");

  const isStudent = row.type === "student";
  const isAlumni = row.type === "alumni";
  const canHighlight = isStudent || isAlumni;

  function close() {
    setMode(null);
    setNote("");
    setPicked(
      row.preferredSupervisorId && row.preferredSupervisorName
        ? [{ id: row.preferredSupervisorId, name: row.preferredSupervisorName }]
        : [],
    );
  }

  function run<T = unknown>(
    fn: () => Promise<{ ok: boolean; data?: T; error?: { title: string; description: string } }>,
    okMsg: string | ((data: T | undefined) => { title: string; description?: string }),
  ) {
    start(async () => {
      const res = await fn();
      if (res.ok) {
        if (typeof okMsg === "function") {
          const msg = okMsg(res.data);
          toast.success(msg.title, msg.description ? { description: msg.description } : undefined);
        } else {
          toast.success(okMsg);
        }
        close();
        await qc.invalidateQueries({ queryKey: ["admin", "table", "people"] });
        router.refresh();
      } else {
        toast.error(res.error?.title ?? "Something went wrong", {
          description: res.error?.description,
        });
      }
    });
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            data-no-row
            aria-label={`Actions for ${row.fullName}`}
          >
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56" data-no-row>
          <DropdownMenuItem
            onSelect={(e) => {
              e.preventDefault();
              window.open(`/people/${row.slug}`, "_blank", "noopener,noreferrer");
            }}
          >
            <ExternalLink className="size-4" />
            View public profile
          </DropdownMenuItem>
          {canHighlight ? (
            <DropdownMenuItem
              disabled={pending}
              onSelect={() => {
                const nextFeatured = !row.featured;
                const cap = spotlightLimitFor(
                  row.type === "alumni" ? (row.mentor ? "mentor" : "alumni") : "student",
                );
                run(
                  () => setPersonFeaturedAction({ id: row.id, featured: nextFeatured }),
                  (data) => {
                    if (!nextFeatured) return { title: "Removed from homepage spotlight" };
                    const evicted = data?.unhighlighted ?? [];
                    return {
                      title: "Highlighted on homepage",
                      description: evicted.length
                        ? `Auto-unhighlighted ${evicted.join(", ")} (max ${cap} spotlight slots).`
                        : undefined,
                    };
                  },
                );
              }}
            >
              {row.featured ? (
                <>
                  <StarOff className="size-4" />
                  Remove homepage highlight
                </>
              ) : (
                <>
                  <Star className="size-4" />
                  Highlight on homepage
                </>
              )}
            </DropdownMenuItem>
          ) : null}
          {isAlumni ? (
            <DropdownMenuItem
              disabled={pending}
              onSelect={() => {
                const nextMentor = !row.mentor;
                run(
                  () => setPersonMentorAction({ id: row.id, mentor: nextMentor }),
                  () =>
                    nextMentor
                      ? {
                          title: "Assigned as Mentor",
                          description: `${row.fullName} now appears in Mentors instead of Alumni.`,
                        }
                      : {
                          title: "Removed Mentor status",
                          description: `${row.fullName} returned to the Alumni section.`,
                        },
                );
              }}
            >
              <Award className="size-4" />
              {row.mentor ? "Remove Mentor status" : "Assign as Mentor"}
            </DropdownMenuItem>
          ) : null}
          {isStudent ? (
            <>
              <DropdownMenuSeparator />
              {row.pendingSupervisorRequest ? (
                <>
                  <DropdownMenuItem onSelect={() => setMode("approve")}>
                    <Check className="size-4" />
                    Approve request
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setMode("reject")}>
                    <X className="size-4" />
                    Reject request
                  </DropdownMenuItem>
                </>
              ) : null}
              <DropdownMenuItem onSelect={() => setMode("allocate")}>
                <UserPlus className="size-4" />
                Allocate supervisor
              </DropdownMenuItem>
              {row.supervisorPersonId ? (
                <DropdownMenuItem onSelect={() => setMode("clear")}>
                  <UserMinus className="size-4" />
                  Clear allocation
                </DropdownMenuItem>
              ) : null}
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog
        open={mode !== null}
        onOpenChange={(o) => {
          if (!o) {
            blockClickThrough();
            close();
          }
        }}
      >
        <DialogContent
          className="gap-4 sm:max-w-md"
          data-no-row
          onCloseAutoFocus={(e) => e.preventDefault()}
          onPointerDownOutside={(e) => {
            const t = e.target as HTMLElement | null;
            if (t?.closest?.("[data-radix-popper-content-wrapper],[data-slot=popover-content]")) {
              e.preventDefault();
              return;
            }
            blockClickThrough();
          }}
          onInteractOutside={(e) => {
            const t = e.target as HTMLElement | null;
            if (t?.closest?.("[data-radix-popper-content-wrapper],[data-slot=popover-content]")) {
              e.preventDefault();
            }
          }}
        >
          <DialogHeader>
            <DialogTitle className="pr-6 text-left">
              {mode === "allocate"
                ? `Allocate supervisor`
                : mode === "approve"
                  ? "Approve supervisor request"
                  : mode === "reject"
                    ? "Reject supervisor request"
                    : "Clear supervisor allocation"}
            </DialogTitle>
            <DialogDescription className="text-left">
              {mode === "clear"
                ? `${row.fullName} will no longer be listed under a supervisor.`
                : mode === "reject"
                  ? `${row.fullName} will be notified that the request was declined.`
                  : `Choose a supervisor for ${row.fullName}.`}
            </DialogDescription>
          </DialogHeader>

          {mode === "allocate" || mode === "approve" ? (
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label>Supervisor</Label>
              <PersonPicker
                type="teacher"
                value={picked}
                onChange={setPicked}
                placeholder="Search supervisors"
                className="w-full"
              />
            </div>
          ) : null}

          {mode === "reject" || mode === "clear" || mode === "approve" || mode === "allocate" ? (
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="sup-note">Note (optional)</Label>
              <Textarea
                id="sup-note"
                className="w-full"
                rows={3}
                maxLength={400}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
          ) : null}

          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="ghost" className="w-full sm:w-auto" onClick={close} disabled={pending}>
              Cancel
            </Button>
            <Button
              className="w-full sm:w-auto"
              variant={mode === "reject" || mode === "clear" ? "destructive" : "default"}
              disabled={
                pending || ((mode === "allocate" || mode === "approve") && picked.length === 0)
              }
              onClick={() => {
                if (mode === "allocate") {
                  run(
                    () =>
                      allocateSupervisorAction({
                        personId: row.id,
                        supervisorPersonId: picked[0]!.id,
                        note,
                      }),
                    "Supervisor allocated",
                  );
                } else if (mode === "approve") {
                  run(
                    () =>
                      reviewSupervisorRequestAction({
                        personId: row.id,
                        decision: "approve",
                        supervisorPersonId: picked[0]!.id,
                        note,
                      }),
                    "Request approved",
                  );
                } else if (mode === "reject") {
                  run(
                    () =>
                      reviewSupervisorRequestAction({
                        personId: row.id,
                        decision: "reject",
                        note,
                      }),
                    "Request rejected",
                  );
                } else if (mode === "clear") {
                  run(
                    () => clearSupervisorAllocationAction({ personId: row.id, note }),
                    "Allocation cleared",
                  );
                }
              }}
            >
              {pending ? <Loader2 className="size-4 animate-spin" /> : null}
              {mode === "allocate"
                ? "Allocate"
                : mode === "approve"
                  ? "Approve"
                  : mode === "reject"
                    ? "Reject"
                    : "Clear"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
