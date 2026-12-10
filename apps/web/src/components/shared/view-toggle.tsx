"use client";

import { LayoutGrid, List, Table2 } from "lucide-react";

import type { ViewMode } from "@/hooks/use-list-state";
import { cn } from "@/lib/utils";

/** Grid (default) or table. `gridLabel="List"` for sections whose alternative is a stacked list. */
export function ViewToggle({
  value,
  onChange,
  gridLabel = "Grid",
  className,
}: {
  value: ViewMode;
  onChange: (v: ViewMode) => void;
  gridLabel?: "Grid" | "List";
  className?: string;
}) {
  const options: { id: ViewMode; label: string; Icon: typeof Table2 }[] =
    gridLabel === "Grid"
      ? [
          { id: "grid", label: "Grid", Icon: LayoutGrid },
          { id: "table", label: "Table", Icon: Table2 },
        ]
      : [
          { id: "table", label: "Table", Icon: Table2 },
          { id: "grid", label: "List", Icon: List },
        ];
  return (
    <div
      role="radiogroup"
      aria-label="View"
      className={cn("bg-surface inline-flex rounded-lg border p-0.5", className)}
    >
      {options.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={value === id}
          aria-label={`${label} view`}
          onClick={() => onChange(id)}
          className={cn(
            "inline-flex h-9 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium transition-colors sm:h-7",
            value === id
              ? "bg-card text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Icon className="size-4" aria-hidden="true" />
          <span className="hidden sm:inline">{label}</span>
        </button>
      ))}
    </div>
  );
}
