"use client";

import type { ReactNode } from "react";

import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

export type ResearchAreaOption = { id: string; name: string };

/**
 * Checkbox grid for choosing up to `max` research areas. Shared by the admin person form,
 * the member's own profile, and profile publications.
 */
export function ResearchAreaPicker({
  areas,
  value,
  onChange,
  disabled,
  max = 6,
  empty,
  className,
}: {
  areas: ResearchAreaOption[];
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  max?: number;
  /** Shown when there are no areas to pick from. */
  empty?: ReactNode;
  className?: string;
}) {
  if (areas.length === 0) {
    return (
      <p className="text-muted-foreground rounded-md border border-dashed px-3 py-2.5 text-xs">
        {empty ?? "No research areas yet."}
      </p>
    );
  }
  return (
    <ul className={cn("grid gap-2 sm:grid-cols-2", className)}>
      {areas.map((a) => {
        const checked = value.includes(a.id);
        return (
          <li key={a.id} className="min-w-0">
            <label className="has-[[data-state=checked]]:border-primary/50 has-[[data-state=checked]]:bg-primary/5 flex min-h-10 cursor-pointer items-start gap-2 rounded-md border px-3 py-2 text-sm">
              <Checkbox
                className="mt-0.5"
                checked={checked}
                disabled={disabled || (!checked && value.length >= max)}
                onCheckedChange={(v) =>
                  onChange(v ? [...value, a.id] : value.filter((x) => x !== a.id))
                }
              />
              <span className="min-w-0 break-words">{a.name}</span>
            </label>
          </li>
        );
      })}
    </ul>
  );
}
