import * as React from "react";
import { Info } from "lucide-react";

import { cn } from "@/lib/utils";

export type FieldAlertTone = "warning" | "error";

/**
 * Inline validation popup shown under a form field: a small bubble with an "i" icon and a
 * pointer toward the field. `warning` (amber) = a required field was left empty; `error`
 * (red) = the value is invalid. Used by `FormMessage` and by hand-rolled field errors.
 */
export function FieldAlert({
  tone = "error",
  id,
  className,
  children,
}: {
  tone?: FieldAlertTone;
  id?: string;
  className?: string;
  children: React.ReactNode;
}) {
  if (!children) return null;
  return (
    <p
      id={id}
      role="alert"
      data-slot="field-alert"
      data-tone={tone}
      className={cn(
        "animate-in fade-in-0 slide-in-from-top-1 relative mt-1 flex w-fit max-w-full items-start gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium leading-snug shadow-sm duration-200",
        // Pointer toward the field above.
        "before:absolute before:-top-[5px] before:left-3 before:size-2 before:rotate-45 before:border-l before:border-t before:content-['']",
        tone === "warning"
          ? "border-amber-300 bg-amber-50 text-amber-900 before:border-amber-300 before:bg-amber-50 dark:border-amber-500/40 dark:bg-amber-950/70 dark:text-amber-100 dark:before:border-amber-500/40 dark:before:bg-amber-950"
          : "border-destructive/40 bg-destructive/10 text-destructive before:border-destructive/40 dark:bg-destructive/15 before:bg-[color-mix(in_oklab,var(--destructive)_10%,var(--background))]",
        className,
      )}
    >
      <Info className="mt-px size-3.5 shrink-0" aria-hidden="true" />
      <span className="min-w-0 break-words">{children}</span>
    </p>
  );
}

/** True for values a user would see as "left blank". */
export function isBlankValue(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  return false;
}
