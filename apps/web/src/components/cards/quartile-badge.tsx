import {
  ISI_QUARTILE_LABEL,
  PAPER_QUARTILE_LABEL,
  type IsiQuartile,
  type PaperQuartile,
} from "@eee/schemas";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const TIER_STYLE: Record<IsiQuartile, string> = {
  Q1: "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
  Q2: "border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-300",
  Q3: "border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300",
  Q4: "border-border bg-muted text-muted-foreground",
};
const SCOPUS_INDEXED_STYLE =
  "border-violet-500/35 bg-violet-500/12 text-violet-700 dark:text-violet-300";

const BADGE_BASE = "num h-5 rounded px-1.5 text-[10px] font-semibold uppercase tracking-wider";

/**
 * ISI (Web of Science) and Scopus quartiles are separate rankings, so each gets its own badge.
 * `quartile` is the Scopus value (Q1–Q4, or `scopus` for indexed only); `isiQuartile` the ISI one.
 */
export function QuartileBadge({
  quartile,
  isiQuartile,
  className,
}: {
  quartile?: PaperQuartile | null;
  isiQuartile?: IsiQuartile | null;
  className?: string;
}) {
  if (!quartile && !isiQuartile) return null;
  return (
    <>
      {isiQuartile ? (
        <Badge variant="outline" className={cn(BADGE_BASE, TIER_STYLE[isiQuartile], className)}>
          {ISI_QUARTILE_LABEL[isiQuartile]}
        </Badge>
      ) : null}
      {quartile ? (
        <Badge
          variant="outline"
          className={cn(
            BADGE_BASE,
            quartile === "scopus" ? SCOPUS_INDEXED_STYLE : TIER_STYLE[quartile],
            className,
          )}
        >
          {PAPER_QUARTILE_LABEL[quartile]}
        </Badge>
      ) : null}
    </>
  );
}
