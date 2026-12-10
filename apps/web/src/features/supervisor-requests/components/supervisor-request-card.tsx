"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, CheckCircle2, Clock3, Loader2, UserRoundSearch, XCircle } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { supervisorRequestInput, type SupervisorRequest } from "@eee/schemas";

import { PersonPicker, type PickedPerson } from "@/components/shared/person-picker";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import {
  cancelSupervisorRequestAction,
  submitSupervisorRequestAction,
} from "@/features/supervisor-requests/actions";
import { formatDate } from "@/lib/format";
import { applyFieldErrors } from "@/lib/forms";

const formSchema = supervisorRequestInput.extend({
  preferredSupervisorId: z.string().nullable().optional(),
});
type FormValues = z.infer<typeof formSchema>;

type Props = {
  request: SupervisorRequest | null;
  allocatedSupervisorName: string | null;
};

export function SupervisorRequestCard({ request, allocatedSupervisorName }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [preferred, setPreferred] = useState<PickedPerson[]>(
    request?.preferredSupervisorId && request.preferredSupervisorName
      ? [{ id: request.preferredSupervisorId, name: request.preferredSupervisorName }]
      : [],
  );
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { message: "", preferredSupervisorId: null },
  });

  const isPending = request?.status === "pending";
  const resolvedStatus =
    request && request.status !== "pending"
      ? (request.status as "approved" | "rejected" | "cancelled")
      : null;

  function submit(values: FormValues) {
    start(async () => {
      const res = await submitSupervisorRequestAction({
        message: values.message,
        preferredSupervisorId: preferred[0]?.id ?? null,
      });
      if (res.ok) {
        toast.success("Request submitted");
        form.reset({ message: "", preferredSupervisorId: null });
        setPreferred([]);
        router.refresh();
      } else {
        applyFieldErrors(form, res.error.fieldErrors);
        toast.error(res.error.title, { description: res.error.description });
      }
    });
  }

  function cancel() {
    start(async () => {
      const res = await cancelSupervisorRequestAction();
      if (res.ok) {
        toast.success("Request cancelled");
        router.refresh();
      } else {
        toast.error(res.error.title, { description: res.error.description });
      }
    });
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader className="space-y-1.5 p-4 sm:p-6">
        <CardTitle className="flex items-center gap-2 text-base">
          <UserRoundSearch className="size-4 shrink-0" />
          <span>Supervisor allocation</span>
        </CardTitle>
        <CardDescription>
          Request to be placed under a lab supervisor. Naming a preferred supervisor is optional.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 p-4 pt-0 sm:p-6 sm:pt-0">
        {allocatedSupervisorName ? (
          <div className="bg-success/10 text-success flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            <p className="min-w-0 break-words">
              Allocated under <span className="font-medium">{allocatedSupervisorName}</span>.
              Contact the office if this needs to change.
            </p>
          </div>
        ) : null}

        {resolvedStatus === "approved" ? (
          <div className="bg-success/10 text-success flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            <div className="min-w-0">
              <p className="font-medium">Request approved</p>
              <p className="mt-0.5 text-xs opacity-90">
                {request?.reviewedAt ? `Reviewed ${formatDate(request.reviewedAt)}. ` : ""}
                {request?.allocatedSupervisorName
                  ? `Assigned to ${request.allocatedSupervisorName}.`
                  : "Your supervisor has been recorded."}
              </p>
              {request?.reviewNote ? (
                <p className="mt-1 text-xs opacity-90">Note: “{request.reviewNote}”</p>
              ) : null}
            </div>
          </div>
        ) : null}

        {resolvedStatus === "rejected" ? (
          <div className="bg-destructive/10 text-destructive flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <div className="min-w-0">
              <p className="font-medium">Request declined</p>
              <p className="text-muted-foreground mt-0.5 text-xs">
                {request?.reviewedAt ? `Reviewed ${formatDate(request.reviewedAt)}. ` : ""}
                You can submit a new request below if you still need a supervisor.
              </p>
              {request?.reviewNote ? (
                <p className="text-muted-foreground mt-1 text-xs">
                  Department note: “{request.reviewNote}”
                </p>
              ) : null}
            </div>
          </div>
        ) : null}

        {resolvedStatus === "cancelled" ? (
          <div className="bg-muted/60 flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm">
            <XCircle className="text-muted-foreground mt-0.5 size-4 shrink-0" />
            <div className="min-w-0">
              <p className="font-medium">Request cancelled</p>
              <p className="text-muted-foreground mt-0.5 text-xs">
                {request?.updatedAt ? `Cancelled ${formatDate(request.updatedAt)}. ` : ""}
                Submit a new request anytime below.
              </p>
            </div>
          </div>
        ) : null}

        {isPending ? (
          <div className="bg-muted/60 flex flex-col gap-3 rounded-lg border px-3 py-3 text-sm">
            <div className="flex items-start gap-2">
              <Clock3 className="text-copper mt-0.5 size-4 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="font-medium">Request pending review</p>
                <p className="text-muted-foreground mt-1 whitespace-pre-wrap break-words">
                  {request.message}
                </p>
                {request.preferredSupervisorName ? (
                  <p className="text-muted-foreground mt-2 text-xs">
                    Preferred: {request.preferredSupervisorName}
                  </p>
                ) : null}
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full sm:w-fit"
              disabled={pending}
              onClick={cancel}
            >
              {pending ? <Loader2 className="size-3.5 animate-spin" /> : null}
              Cancel request
            </Button>
          </div>
        ) : (
          <Form {...form}>
            <form onSubmit={form.handleSubmit(submit)} className="flex flex-col gap-4" noValidate>
              <FormField
                control={form.control}
                name="message"
                render={({ field }) => (
                  <FormItem className="min-w-0">
                    <FormLabel>Formal request</FormLabel>
                    <FormControl>
                      <Textarea
                        className="w-full"
                        rows={4}
                        maxLength={600}
                        placeholder="Please allocate me under a supervisor for my undergraduate research work…"
                        {...field}
                      />
                    </FormControl>
                    <FormDescription className="text-xs">
                      At least 20 characters. Admins review every request.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="flex min-w-0 flex-col gap-1.5">
                <FormLabel>Preferred supervisor (optional)</FormLabel>
                <PersonPicker
                  type="teacher"
                  value={preferred}
                  onChange={setPreferred}
                  placeholder="Search supervisors by name"
                  className="w-full"
                />
                <p className="text-muted-foreground text-xs">
                  Leave empty if your supervisor is not listed yet — the office can still allocate
                  you.
                </p>
              </div>
              <Button type="submit" className="press w-full sm:w-fit" disabled={pending}>
                {pending ? <Loader2 className="size-4 animate-spin" /> : null}
                Submit request
              </Button>
            </form>
          </Form>
        )}
      </CardContent>
    </Card>
  );
}
