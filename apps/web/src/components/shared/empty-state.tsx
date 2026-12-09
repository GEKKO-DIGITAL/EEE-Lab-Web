import { Inbox } from "lucide-react";

import { cn } from "@/lib/utils";

export function EmptyState({
  icon: IconCmp = Inbox,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "bg-card flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed px-6 py-14 text-center",
        className,
      )}
    >
      <span className="bg-muted text-foreground/80 flex size-11 items-center justify-center rounded-full shadow-sm">
        <IconCmp className="size-5" />
      </span>
      <div className="flex flex-col gap-1">
        <p className="text-foreground font-medium">{title}</p>
        {description ? (
          <p className="text-foreground/75 max-w-sm text-pretty text-sm">{description}</p>
        ) : null}
      </div>
      {action}
    </div>
  );
}
