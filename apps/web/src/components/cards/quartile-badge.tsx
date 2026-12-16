import {
  ISI_QUARTILE_LABEL,
  PAPER_QUARTILE_LABEL,
  type IsiQuartile,
  type PaperQuartile,
} from "@eee/schemas";

import { cn } from "@/lib/utils";

/** Fixed colour per index, so ISI and Scopus are told apart at a glance. */
const INDEX_STYLE = {
  isi: "bg-blue-600 text-white dark:bg-blue-500",
  scopus: "bg-orange-500 text-white",
} as const;

/** Tier colour on the quartile half. */
const TIER_STYLE: Record<IsiQuartile, string> = {
  Q1: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  Q2: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  Q3: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  Q4: "bg-muted text-muted-foreground",
};

function TwoToneBadge({
  index,
  indexLabel,
  value,
  valueClass,
  label,
  className,
}: {
  index: keyof typeof INDEX_STYLE;
  indexLabel: string;
  value: string;
  valueClass: string;
  label: string;
  className?: string;
}) {
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn(
        "num border-border/60 inline-flex h-5 shrink-0 items-stretch overflow-hidden rounded border text-[10px] font-semibold uppercase leading-none tracking-wider",
        className,
      )}
    >
      <span className={cn("flex items-center px-1.5", INDEX_STYLE[index])}>{indexLabel}</span>
      <span className={cn("flex items-center px-1.5", valueClass)}>{value}</span>
    </span>
  );
}

/**
 * ISI (Web of Science) and Scopus quartiles are separate rankings, so each gets its own
 * two-tone badge: index colour on the left (ISI blue, Scopus orange), tier colour on the right.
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
        <TwoToneBadge
          index="isi"
          indexLabel="ISI"
          value={isiQuartile}
          valueClass={TIER_STYLE[isiQuartile]}
          label={ISI_QUARTILE_LABEL[isiQuartile]}
          className={className}
        />
      ) : null}
      {quartile ? (
        <TwoToneBadge
          index="scopus"
          indexLabel="Scopus"
          value={quartile === "scopus" ? "Indexed" : quartile}
          valueClass={
            quartile === "scopus" ? "bg-muted text-muted-foreground" : TIER_STYLE[quartile]
          }
          label={quartile === "scopus" ? "Scopus indexed" : PAPER_QUARTILE_LABEL[quartile]}
          className={className}
        />
      ) : null}
    </>
  );
}
