"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock3,
  GraduationCap,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";

import { MAX_EXTENSION_YEARS } from "@eee/schemas";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
  submitGraduationExtendAction,
  submitGraduationUpgradeAction,
} from "@/features/graduation/actions";
import { formatDate } from "@/lib/format";

export type StudentGraduationRequestSummary = {
  kind: "upgrade" | "extend";
  status: "pending" | "approved" | "rejected" | "auto_completed";
  currentGraduationYear: number;
  finalSemester: string | null;
  thesisTitle: string | null;
  requestedGraduationYear: number | null;
  reviewNote: string | null;
  createdAt: string;
};

type Props = {
  graduationYear: number;
  currentYear: number;
  request: StudentGraduationRequestSummary | null;
};

const SEMESTERS = ["Spring", "Summer", "Autumn"] as const;

export function GraduationBanner({ graduationYear, currentYear, request }: Props) {
  const [modal, setModal] = useState<"upgrade" | "extend" | null>(null);
  const transitionYear = graduationYear + 1;
  const overdue = graduationYear < currentYear;

  const isPending = request?.status === "pending";
  const isRejected =
    request?.status === "rejected" && request.currentGraduationYear === graduationYear;
  const extendLocked = isRejected && request.kind === "extend";

  if (isPending) {
    return (
      <Card className="border-primary/30 bg-primary/5">
        <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="bg-primary/15 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
              <Clock3 className="size-5" />
            </span>
            <div className="flex flex-col gap-1">
              <p className="text-sm font-semibold">
                {request.kind === "upgrade"
                  ? "Early Alumni upgrade pending department review"
                  : `Graduation extension to ${request.requestedGraduationYear} pending review`}
              </p>
              <p className="text-muted-foreground text-xs">
                {request.kind === "upgrade"
                  ? `Submitted ${formatDate(request.createdAt)} (${request.finalSemester ?? "final term"}). Once approved, your profile will move to the Alumni directory automatically.`
                  : `Submitted ${formatDate(request.createdAt)}. Automatic Alumni transition is paused while the department reviews your year-gap request.`}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card className="border-copper/40 bg-copper/5">
        <CardContent className="flex flex-col gap-4 p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              <span className="bg-copper/15 text-copper flex size-10 shrink-0 items-center justify-center rounded-lg">
                <GraduationCap className="size-5" />
              </span>
              <div className="flex flex-col gap-1">
                <p className="text-sm font-semibold">
                  Expected graduation: <span className="num">{graduationYear}</span>
                </p>
                <p className="text-muted-foreground text-xs">
                  {overdue ? (
                    <>
                      Your recorded expected graduation year (
                      <span className="num">{graduationYear}</span>) has passed. Your account is
                      queued to transition to <strong>Alumni</strong> automatically in the next
                      scheduled run.
                    </>
                  ) : (
                    <>
                      Your account and directory profile will automatically transition to{" "}
                      <strong>Alumni</strong> on{" "}
                      <span className="num text-foreground font-medium">
                        Jan 1, {transitionYear}
                      </span>{" "}
                      — no manual work needed if you graduate on schedule.
                    </>
                  )}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Button type="button" size="sm" className="press" onClick={() => setModal("upgrade")}>
                <CheckCircle2 className="size-4" /> I&apos;ve graduated — upgrade now
              </Button>
              {!extendLocked ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setModal("extend")}
                >
                  <CalendarClock className="size-4" /> I have a year gap — still studying
                </Button>
              ) : null}
            </div>
          </div>

          {isRejected ? (
            <div className="bg-background/80 flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs">
              <AlertCircle className="text-warning mt-0.5 size-4 shrink-0" />
              <div className="flex flex-col gap-0.5">
                <p className="font-medium">
                  Previous {request.kind === "extend" ? "extension" : "upgrade"} request was
                  declined
                </p>
                {request.reviewNote ? (
                  <p className="text-muted-foreground">Department note: “{request.reviewNote}”</p>
                ) : null}
                {extendLocked ? (
                  <p className="text-muted-foreground">
                    If you still need your expected graduation year updated, contact the department
                    office directly.
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {modal === "upgrade" ? (
        <UpgradeDialog graduationYear={graduationYear} onClose={() => setModal(null)} />
      ) : null}
      {modal === "extend" ? (
        <ExtendDialog
          graduationYear={graduationYear}
          currentYear={currentYear}
          onClose={() => setModal(null)}
        />
      ) : null}
    </>
  );
}

function UpgradeDialog({
  graduationYear,
  onClose,
}: {
  graduationYear: number;
  onClose: () => void;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [term, setTerm] = useState<(typeof SEMESTERS)[number]>("Spring");
  const [year, setYear] = useState(String(graduationYear));
  const [thesisTitle, setThesisTitle] = useState("");
  const [supervisorName, setSupervisorName] = useState("");
  const [currentPosition, setCurrentPosition] = useState("");
  const [currentOrganization, setCurrentOrganization] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!confirmed) {
      setError("Please confirm you have completed your degree requirements.");
      return;
    }
    start(async () => {
      const res = await submitGraduationUpgradeAction({
        finalSemester: `${term} ${year.trim()}`,
        thesisTitle,
        supervisorName,
        currentPosition,
        currentOrganization,
        declarationConfirmed: true,
      });
      if (!res.ok) {
        const firstField = res.error.fieldErrors
          ? Object.values(res.error.fieldErrors)[0]
          : undefined;
        setError(firstField ?? res.error.description);
        return;
      }
      toast.success("Alumni upgrade request submitted for review");
      router.refresh();
      onClose();
    });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Request early Alumni transition</DialogTitle>
          <DialogDescription>
            No certificate image is needed. Share your final-year academic details so a department
            admin can verify and move your profile to Alumni right away.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label>Final completed semester</Label>
              <Select value={term} onValueChange={(v) => setTerm(v as (typeof SEMESTERS)[number])}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SEMESTERS.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="upgrade-year">Year</Label>
              <Input
                id="upgrade-year"
                className="num"
                inputMode="numeric"
                maxLength={4}
                value={year}
                onChange={(e) => setYear(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="upgrade-thesis">Final year project / thesis title</Label>
            <Input
              id="upgrade-thesis"
              maxLength={200}
              placeholder="e.g. Grid-Tied Solar Inverter MPPT Controller"
              value={thesisTitle}
              onChange={(e) => setThesisTitle(e.target.value)}
              required
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="upgrade-supervisor">Thesis / capstone supervisor</Label>
            <Input
              id="upgrade-supervisor"
              maxLength={100}
              placeholder="e.g. Dr. Mahbubur Rahman"
              value={supervisorName}
              onChange={(e) => setSupervisorName(e.target.value)}
              required
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="upgrade-position">
                Current position{" "}
                <span className="text-muted-foreground font-normal">(optional)</span>
              </Label>
              <Input
                id="upgrade-position"
                maxLength={160}
                placeholder="e.g. Junior Engineer / M.Sc. Student"
                value={currentPosition}
                onChange={(e) => setCurrentPosition(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="upgrade-org">
                Organization / University{" "}
                <span className="text-muted-foreground font-normal">(optional)</span>
              </Label>
              <Input
                id="upgrade-org"
                maxLength={160}
                placeholder="e.g. DESCO / BUET"
                value={currentOrganization}
                onChange={(e) => setCurrentOrganization(e.target.value)}
              />
            </div>
          </div>

          <p className="bg-muted/50 text-muted-foreground rounded-lg border px-3 py-2 text-xs">
            Once transitioned to Alumni, all published projects stay on your profile and you gain
            Alumni job-posting access. Submit any unfinished student project drafts before
            upgrading.
          </p>

          <label className="flex items-start gap-2.5 text-sm">
            <Checkbox
              checked={confirmed}
              onCheckedChange={(v) => setConfirmed(v === true)}
              className="mt-0.5"
            />
            <span className="text-xs leading-relaxed">
              I confirm that I have completed my B.Sc. in EEE degree requirements at IIUC.
            </span>
          </label>

          {error ? (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending} className="press">
              {pending ? <Loader2 className="size-4 animate-spin" /> : null}
              Submit upgrade request
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ExtendDialog({
  graduationYear,
  currentYear,
  onClose,
}: {
  graduationYear: number;
  currentYear: number;
  onClose: () => void;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const minYear = Math.max(graduationYear + 1, currentYear);
  const maxYear = Math.max(graduationYear, currentYear) + MAX_EXTENSION_YEARS;
  const yearOptions = Array.from({ length: maxYear - minYear + 1 }, (_, i) => minYear + i);

  const [targetYear, setTargetYear] = useState(String(yearOptions[0] ?? graduationYear + 1));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await submitGraduationExtendAction({
        requestedGraduationYear: Number(targetYear),
        reason,
      });
      if (!res.ok) {
        const firstField = res.error.fieldErrors
          ? Object.values(res.error.fieldErrors)[0]
          : undefined;
        setError(firstField ?? res.error.description);
        return;
      }
      toast.success("Graduation extension request submitted");
      router.refresh();
      onClose();
    });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Extend expected graduation year</DialogTitle>
          <DialogDescription>
            Have a year gap or remaining semesters? Request a new expected graduation year so the
            automated job keeps you listed as a current student.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label>New expected graduation year</Label>
            <Select value={targetYear} onValueChange={setTargetYear}>
              <SelectTrigger className="num">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {yearOptions.map((y) => (
                  <SelectItem key={y} value={String(y)} className="num">
                    {y}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-muted-foreground text-xs">
              Up to {MAX_EXTENSION_YEARS} years from your current recorded year (
              <span className="num">{graduationYear}</span>).
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="extend-reason">Reason</Label>
            <Textarea
              id="extend-reason"
              rows={3}
              maxLength={600}
              placeholder="e.g. Thesis defense scheduled for Spring 2027, or retaking two core courses."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
            />
            <p className="text-muted-foreground text-xs">
              Only visible to department reviewers — never shown on your public profile.
            </p>
          </div>

          {error ? (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending} className="press">
              {pending ? <Loader2 className="size-4 animate-spin" /> : null}
              Submit extension request
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
