"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button, type buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { ActionResult } from "@/lib/errors/action-result";
import type { VariantProps } from "class-variance-authority";

type Props<I> = {
  /**
   * Runs the server action; return the ActionResult so errors surface as toasts.
   * From a Server Component pass the action itself plus `input` (functions made inline
   * cannot cross to the client); from a Client Component a closure also works.
   */
  action: (input: I) => Promise<ActionResult<unknown>>;
  input?: I;
  title: string;
  description?: string;
  confirmLabel?: string;
  successMessage?: string;
  /** Skip the dialog for low-risk toggles. */
  immediate?: boolean;
  /** Query key prefixes to invalidate after success. */
  invalidate?: readonly unknown[][];
  /** Optional route to navigate to after a successful action (e.g. deleting from an edit page). */
  redirectTo?: string;
  variant?: VariantProps<typeof buttonVariants>["variant"];
  size?: VariantProps<typeof buttonVariants>["size"];
  className?: string;
  disabled?: boolean;
  children: React.ReactNode;
};

/** Button that runs a server action, optionally behind a confirm dialog. */
export function ConfirmAction<I = void>({
  action,
  input,
  title,
  description,
  confirmLabel = "Confirm",
  successMessage,
  immediate,
  invalidate,
  redirectTo,
  variant = "outline",
  size = "sm",
  className,
  disabled,
  children,
}: Props<I>) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  const qc = useQueryClient();

  function run() {
    start(async () => {
      const res = await action(input as I);
      if (res.ok) {
        if (successMessage) toast.success(successMessage);
        if (invalidate?.length) {
          await Promise.all(invalidate.map((key) => qc.invalidateQueries({ queryKey: key })));
        }
        setOpen(false);
        if (redirectTo) {
          router.push(redirectTo);
        }
        router.refresh();
      } else toast.error(res.error.title, { description: res.error.description });
    });
  }

  if (immediate) {
    return (
      <Button
        type="button"
        variant={variant}
        size={size}
        className={className}
        onClick={run}
        disabled={disabled || pending}
        data-no-row
      >
        {pending ? <Loader2 className="size-4 animate-spin" /> : children}
      </Button>
    );
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant={variant}
          size={size}
          className={className}
          disabled={disabled}
          data-no-row
        >
          {children}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
            Cancel
          </Button>
          <Button
            type="button"
            variant={variant === "destructive" ? "destructive" : "default"}
            onClick={run}
            disabled={pending}
          >
            {pending ? <Loader2 className="size-4 animate-spin" /> : null} {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
