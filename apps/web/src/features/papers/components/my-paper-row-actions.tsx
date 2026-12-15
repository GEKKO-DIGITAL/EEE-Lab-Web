"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  ExternalLink,
  Loader2,
  MoreVertical,
  Pencil,
  Trash2,
  UserCheck,
  UserMinus,
} from "lucide-react";
import { toast } from "sonner";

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
import { deletePaperAction, togglePaperOnMyProfileAction } from "@/features/papers/actions";
import { keys } from "@/lib/query/keys";

export function MyPaperRowActions({
  paperId,
  title,
  status,
  editHref,
  isTaggedAuthor,
  onMyProfile,
  canEdit,
  canDelete,
}: {
  paperId: string;
  title: string;
  status: string;
  editHref: string;
  isTaggedAuthor: boolean;
  onMyProfile: boolean;
  canEdit: boolean;
  canDelete: boolean;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const [pending, start] = useTransition();
  const [confirmDelete, setConfirmDelete] = useState(false);

  function handleToggleProfile() {
    const nextShow = !onMyProfile;
    start(async () => {
      const res = await togglePaperOnMyProfileAction({ paperId, show: nextShow });
      if (res.ok) {
        toast.success(
          nextShow ? "Added to your profile" : "Removed from your profile",
          nextShow && status !== "published"
            ? {
                description:
                  "It will appear on your public profile automatically once an admin publishes it.",
              }
            : undefined,
        );
        await qc.invalidateQueries({ queryKey: keys.papers.all });
        router.refresh();
      } else {
        toast.error(res.error.title, { description: res.error.description });
      }
    });
  }

  function handleDelete() {
    start(async () => {
      const res = await deletePaperAction(paperId);
      if (res.ok) {
        toast.success("Paper deleted");
        setConfirmDelete(false);
        await Promise.all([
          qc.invalidateQueries({ queryKey: ["admin", "table", "papers"] }),
          qc.invalidateQueries({ queryKey: keys.papers.all }),
          qc.invalidateQueries({ queryKey: ["search"] }),
        ]);
        router.refresh();
      } else {
        toast.error(res.error.title, { description: res.error.description });
      }
    });
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={pending}
            aria-label={`Actions for ${title}`}
          >
            {pending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <MoreVertical className="size-4" />
            )}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {isTaggedAuthor ? (
            <DropdownMenuItem disabled={pending} onSelect={handleToggleProfile}>
              {onMyProfile ? (
                <>
                  <UserMinus className="size-4" />
                  Remove from my profile
                </>
              ) : (
                <>
                  <UserCheck className="size-4" />
                  Add to my profile
                </>
              )}
            </DropdownMenuItem>
          ) : null}
          {status === "published" ? (
            <DropdownMenuItem asChild>
              <Link href={`/papers/${paperId}`} target="_blank" rel="noreferrer">
                <ExternalLink className="size-4" />
                View public page
              </Link>
            </DropdownMenuItem>
          ) : null}
          {canEdit ? (
            <DropdownMenuItem asChild>
              <Link href={editHref}>
                <Pencil className="size-4" />
                Edit paper
              </Link>
            </DropdownMenuItem>
          ) : null}
          {canDelete ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                disabled={pending}
                onSelect={() => setConfirmDelete(true)}
              >
                <Trash2 className="size-4" />
                Delete paper
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete “{title}”?</DialogTitle>
            <DialogDescription>
              This permanently removes the paper record for all tagged authors.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              disabled={pending}
              onClick={() => setConfirmDelete(false)}
            >
              Cancel
            </Button>
            <Button type="button" variant="destructive" disabled={pending} onClick={handleDelete}>
              {pending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Trash2 className="size-4" />
              )}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
