"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, Send } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { applyToOpportunityAction } from "@/features/opportunities/actions";

export function ApplyForm({
  opportunityId,
  applied,
  appliedAt,
}: {
  opportunityId: string;
  applied: boolean;
  appliedAt?: string | null;
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();

  if (applied) {
    return (
      <div className="bg-success/10 text-success flex items-start gap-2 rounded-lg p-3 text-sm">
        <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
        <span>
          Application sent
          {appliedAt
            ? ` on ${new Date(appliedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`
            : ""}
          . The poster will contact you by email.
        </span>
      </div>
    );
  }

  function submit() {
    start(async () => {
      const res = await applyToOpportunityAction(opportunityId, { message });
      if (res.ok) {
        toast.success("Application sent");
        router.refresh();
      } else toast.error(res.error.title, { description: res.error.description });
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="apply-message">Short message (optional)</Label>
        <Textarea
          id="apply-message"
          rows={4}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          maxLength={2000}
          placeholder="Why you're a fit, availability, links to work…"
        />
      </div>
      <Button onClick={submit} disabled={pending} className="press w-full">
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />} Apply
        with my profile
      </Button>
      <p className="text-muted-foreground text-center text-xs">
        Your name and account email are shared with the poster.
      </p>
    </div>
  );
}
