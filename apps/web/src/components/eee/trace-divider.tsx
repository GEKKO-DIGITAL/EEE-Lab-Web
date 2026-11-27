import { cn } from "@/lib/utils";

/**
 * Section divider drawn as a circuit trace with solder-pad nodes.
 * An optional label sits on the trace like a component designator.
 */
export function TraceDivider({ label, className }: { label?: string; className?: string }) {
  return (
    <div
      role="separator"
      className={cn("text-muted-foreground/70 flex items-center gap-3", className)}
    >
      <span className="size-2 rounded-full border-2 border-current" />
      <span className="bg-current/40 h-px flex-1" />
      {label ? (
        <span className="num text-muted-foreground text-[11px] font-medium uppercase tracking-[0.18em]">
          {label}
        </span>
      ) : null}
      <span className="bg-current/40 h-px flex-1" />
      <span className="size-2 rounded-full border-2 border-current" />
    </div>
  );
}
