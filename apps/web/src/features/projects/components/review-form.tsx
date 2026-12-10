"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, CircleDashed, Loader2, XCircle } from "lucide-react";
import { toast } from "sonner";

import type { ProjectReviewInput } from "@eee/schemas";

import { FieldAlert } from "@/components/ui/field-alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { reviewProjectAction } from "@/features/projects/actions";
import { cn } from "@/lib/utils";

const DECISIONS: {
  value: ProjectReviewInput["decision"];
  label: string;
  hint: string;
  Icon: typeof CheckCircle2;
  cls: string;
}[] = [
  {
    value: "approve",
    label: "Approve & publish",
    hint: "Goes live on the public site",
    Icon: CheckCircle2,
    cls: "data-[active=true]:border-success data-[active=true]:bg-success/10 data-[active=true]:text-success",
  },
  {
    value: "changes",
    label: "Request changes",
    hint: "Student can edit and resubmit",
    Icon: CircleDashed,
    cls: "data-[active=true]:border-warning data-[active=true]:bg-warning/10 data-[active=true]:text-warning",
  },
  {
    value: "reject",
    label: "Not accepted",
    hint: "Closes the submission",
    Icon: XCircle,
    cls: "data-[active=true]:border-destructive data-[active=true]:bg-destructive/10 data-[active=true]:text-destructive",
  },
];

export function ReviewForm({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [decision, setDecision] = useState<ProjectReviewInput["decision"] | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit() {
    if (!decision) return setError("Choose a decision.");
    if (text.trim().length < 2) return setError("Add a note for the student — even a short one.");
    setError(null);
    start(async () => {
      const res = await reviewProjectAction(projectId, { decision, text: text.trim() });
      if (res.ok) {
        toast.success(
          decision === "approve"
            ? "Published"
            : decision === "changes"
              ? "Changes requested"
              : "Submission closed",
        );
        router.push("/portal/teach/reviews");
        router.refresh();
      } else toast.error(res.error.title, { description: res.error.description });
    });
  }

  return (
    <div className="bg-card flex flex-col gap-4 rounded-xl border p-4">
      <div role="radiogroup" aria-label="Decision" className="grid gap-2">
        {DECISIONS.map((d) => (
          <button
            key={d.value}
            type="button"
            role="radio"
            aria-checked={decision === d.value}
            data-active={decision === d.value}
            onClick={() => setDecision(d.value)}
            className={cn(
              "hover:bg-accent/50 flex items-start gap-3 rounded-lg border p-3 text-left transition-colors",
              d.cls,
            )}
          >
            <d.Icon className="mt-0.5 size-4 shrink-0" />
            <span className="flex flex-col">
              <span className="text-sm font-medium">{d.label}</span>
              <span className="text-muted-foreground text-xs">{d.hint}</span>
            </span>
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="review-note">Note to the student</Label>
        <Textarea
          id="review-note"
          rows={5}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="What's strong, what to fix, what's missing…"
          maxLength={4000}
        />
      </div>
      {error ? <FieldAlert>{error}</FieldAlert> : null}
      <Button onClick={submit} disabled={pending} className="press">
        {pending ? <Loader2 className="size-4 animate-spin" /> : null} Send decision
      </Button>
    </div>
  );
}
