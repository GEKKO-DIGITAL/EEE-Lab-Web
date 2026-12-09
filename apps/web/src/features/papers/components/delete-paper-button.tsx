"use client";

import { Trash2 } from "lucide-react";

import { ConfirmAction } from "@/components/admin/confirm-action";
import { deletePaperAction } from "@/features/papers/actions";

export function DeletePaperButton({ id, title }: { id: string; title: string }) {
  return (
    <ConfirmAction
      action={() => deletePaperAction(id)}
      title="Delete this paper?"
      description={`“${title}” will be removed from the site and from each author's profile.`}
      confirmLabel="Delete"
      successMessage="Paper deleted"
      invalidate={[["admin", "table", "papers"], ["papers"], ["search"]]}
      variant="ghost"
      size="icon-sm"
    >
      <Trash2 className="text-muted-foreground size-4" aria-hidden="true" />
      <span className="sr-only">Delete {title}</span>
    </ConfirmAction>
  );
}
