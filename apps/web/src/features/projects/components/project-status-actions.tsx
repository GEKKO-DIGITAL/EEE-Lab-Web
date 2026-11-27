"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, Send, Undo2 } from "lucide-react";
import { toast } from "sonner";

import type { ProjectStatus } from "@eee/schemas";

import { Button } from "@/components/ui/button";
import { submitProjectAction, withdrawProjectAction } from "@/features/projects/actions";

export function ProjectStatusActions({
  id,
  status,
  canSubmit,
  blocker,
}: {
  id: string;
  status: ProjectStatus;
  canSubmit: boolean;
  blocker: string | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();

  const run = (
    fn: () => Promise<{ ok: boolean; error?: { title: string; description: string } }>,
    success: string,
  ) =>
    start(async () => {
      const res = await fn();
      if (res.ok) {
        toast.success(success);
        router.refresh();
      } else toast.error(res.error!.title, { description: res.error!.description });
    });

  if (status === "draft" || status === "changes_requested") {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link href={`/portal/projects/${id}/edit`}>
              <Pencil className="size-4" /> Edit
            </Link>
          </Button>
          <Button
            onClick={() => run(() => submitProjectAction(id), "Submitted for review")}
            disabled={pending || !canSubmit}
            className="press"
          >
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            {status === "changes_requested" ? "Resubmit" : "Submit for review"}
          </Button>
        </div>
        {!canSubmit && blocker ? <p className="text-muted-foreground text-xs">{blocker}</p> : null}
      </div>
    );
  }
  if (status === "submitted") {
    return (
      <Button
        variant="outline"
        onClick={() => run(() => withdrawProjectAction(id), "Moved back to draft")}
        disabled={pending}
      >
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Undo2 className="size-4" />}{" "}
        Withdraw submission
      </Button>
    );
  }
  return null;
}
