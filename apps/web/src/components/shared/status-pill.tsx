import { cn } from "@/lib/utils";

const TONE: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  review: "bg-warning/12 text-warning",
  submitted: "bg-primary/10 text-primary",
  changes_requested: "bg-warning/12 text-warning",
  approved: "bg-success/12 text-success",
  auto_completed: "bg-primary/10 text-primary",
  published: "bg-success/12 text-success",
  rejected: "bg-destructive/10 text-destructive",
  archived: "bg-muted text-muted-foreground",
  pending: "bg-warning/12 text-warning",
  active: "bg-success/12 text-success",
  suspended: "bg-destructive/10 text-destructive",
  open: "bg-success/12 text-success",
  closed: "bg-muted text-muted-foreground",
  confirmed: "bg-success/12 text-success",
  waitlisted: "bg-warning/12 text-warning",
  cancelled: "bg-muted text-muted-foreground",
  upgrade: "bg-primary/10 text-primary",
  extend: "bg-warning/12 text-warning",
};

/** Small uppercase status chip; colours map common workflow states. */
export function StatusPill({
  status,
  label,
  className,
}: {
  status: string;
  label?: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "num inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
        TONE[status] ?? TONE.draft,
        className,
      )}
    >
      {(label ?? status).replace(/_/g, " ")}
    </span>
  );
}
