import { PAPER_QUARTILE_LABEL, type PaperQuartile } from "@eee/schemas";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const QUARTILE_STYLE: Record<PaperQuartile, string> = {
  Q1: "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
  Q2: "border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-300",
  Q3: "border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300",
  Q4: "border-border bg-muted text-muted-foreground",
  scopus: "border-violet-500/35 bg-violet-500/12 text-violet-700 dark:text-violet-300",
};

export function QuartileBadge({
  quartile,
  className,
}: {
  quartile?: PaperQuartile | null;
  className?: string;
}) {
  if (!quartile) return null;
  return (
    <Badge
      variant="outline"
      className={cn(
        "num h-5 rounded px-1.5 text-[10px] font-semibold uppercase tracking-wider",
        QUARTILE_STYLE[quartile],
        className,
      )}
    >
      {PAPER_QUARTILE_LABEL[quartile]}
    </Badge>
  );
}
