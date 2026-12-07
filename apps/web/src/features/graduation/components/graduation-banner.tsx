"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock3,
  GraduationCap,
  Loader2,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import {
  FINAL_SEMESTERS,
  graduationExtendInput,
  graduationUpgradeInput,
  MAX_EXTENSION_YEARS,
  type FinalSemesterTerm,
  type GraduationExtendInput,
  type GraduationUpgradeInput,
} from "@eee/schemas";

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
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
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
import type { StudentGraduationRequestSummary } from "@/features/graduation/presenters";
import { formatDate } from "@/lib/format";
import { applyFieldErrors } from "@/lib/forms";

export type { StudentGraduationRequestSummary };

type Props = {
  graduationYear: number;
  currentYear: number;
  request: StudentGraduationRequestSummary | null;
};

export function GraduationBanner({ graduationYear, currentYear, request }: Props) {
  const [modal, setModal] = useState<"upgrade" | "extend" | null>(null);
  const transitionYear = graduationYear + 1;
  const overdue = graduationYear < currentYear;

  const isPending = request?.status === "pending";
  const isRejected =
    request?.status === "rejected" && request.currentGraduationYear === graduationYear;
  const extendLocked =
    request?.rejectedExtensionYear === graduationYear || (isRejected && request.kind === "extend");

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
  const [term, setTerm] = useState<FinalSemesterTerm>("Spring");
  const [year, setYear] = useState(String(graduationYear));
  const [error, setError] = useState<string | null>(null);

  const form = useForm<GraduationUpgradeInput>({
    resolver: zodResolver(graduationUpgradeInput),
    defaultValues: {
      finalSemester: `Spring ${graduationYear}`,
      thesisTitle: "",
      supervisorName: "",
      currentPosition: "",
      currentOrganization: "",
      declarationConfirmed: false as unknown as true,
    },
  });

  function updateSemester(nextTerm: FinalSemesterTerm, nextYear: string) {
    setTerm(nextTerm);
    setYear(nextYear);
    form.setValue("finalSemester", `${nextTerm} ${nextYear.trim()}`, { shouldValidate: true });
  }

  function onSubmit(values: GraduationUpgradeInput) {
    setError(null);
    start(async () => {
      const res = await submitGraduationUpgradeAction(values);
      if (!res.ok) {
        applyFieldErrors(form, res.error.fieldErrors);
        if (!res.error.fieldErrors) setError(res.error.description);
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
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
            <FormField
              control={form.control}
              name="finalSemester"
              render={() => (
                <FormItem>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                      <FormLabel>Final completed semester</FormLabel>
                      <Select
                        value={term}
                        onValueChange={(v) => updateSemester(v as FinalSemesterTerm, year)}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {FINAL_SEMESTERS.map((s) => (
                            <SelectItem key={s} value={s}>
                              {s}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="grad-term-year">Year</Label>
                      <Input
                        id="grad-term-year"
                        inputMode="numeric"
                        maxLength={4}
                        className="num"
                        value={year}
                        onChange={(e) => updateSemester(term, e.target.value)}
                      />
                    </div>
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="thesisTitle"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Thesis or final-year project title</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="e.g. MPPT Controller for Grid-Connected Solar PV"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="supervisorName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Thesis / project supervisor</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. Dr. Mahbubur Rahman" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid gap-3 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="currentPosition"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      Current role{" "}
                      <span className="text-muted-foreground font-normal">(optional)</span>
                    </FormLabel>
                    <FormControl>
                      <Input
                        placeholder="e.g. Junior Engineer"
                        {...field}
                        value={field.value ?? ""}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="currentOrganization"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      Organization{" "}
                      <span className="text-muted-foreground font-normal">(optional)</span>
                    </FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. DESCO / IIUC" {...field} value={field.value ?? ""} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <p className="bg-muted/50 text-muted-foreground rounded-lg border px-3 py-2 text-xs">
              Note: Moving to Alumni keeps your published papers and projects intact and unlocks
              Alumni job-posting access. Submit any unfinished student project drafts before
              upgrading.
            </p>

            <FormField
              control={form.control}
              name="declarationConfirmed"
              render={({ field }) => (
                <FormItem>
                  <label className="flex items-start gap-2.5 text-sm">
                    <FormControl>
                      <Checkbox
                        checked={field.value === true}
                        onCheckedChange={(v) => field.onChange(v === true)}
                        className="mt-0.5"
                      />
                    </FormControl>
                    <span className="text-xs leading-relaxed">
                      I confirm that I have completed my B.Sc. in EEE degree requirements at IIUC.
                    </span>
                  </label>
                  <FormMessage />
                </FormItem>
              )}
            />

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
        </Form>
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
  const [error, setError] = useState<string | null>(null);

  const form = useForm<GraduationExtendInput>({
    resolver: zodResolver(graduationExtendInput),
    defaultValues: {
      requestedGraduationYear: yearOptions[0] ?? graduationYear + 1,
      reason: "",
    },
  });

  function onSubmit(values: GraduationExtendInput) {
    setError(null);
    start(async () => {
      const res = await submitGraduationExtendAction(values);
      if (!res.ok) {
        applyFieldErrors(form, res.error.fieldErrors);
        if (!res.error.fieldErrors) setError(res.error.description);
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
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
            <FormField
              control={form.control}
              name="requestedGraduationYear"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>New expected graduation year</FormLabel>
                  <Select
                    value={String(field.value)}
                    onValueChange={(v) => field.onChange(Number(v))}
                  >
                    <FormControl>
                      <SelectTrigger className="num">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {yearOptions.map((y) => (
                        <SelectItem key={y} value={String(y)} className="num">
                          {y}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormDescription>
                    Up to {MAX_EXTENSION_YEARS} years from your current recorded year (
                    <span className="num">{graduationYear}</span>).
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="reason"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Reason</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={3}
                      maxLength={600}
                      placeholder="e.g. Thesis defense scheduled for Spring 2027, or retaking two core courses."
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>
                    Only visible to department reviewers — never shown on your public profile.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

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
        </Form>
      </DialogContent>
    </Dialog>
  );
}
