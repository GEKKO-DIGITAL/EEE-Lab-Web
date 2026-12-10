import { CountUp } from "@/components/astryx/count-up";
import { cn } from "@/lib/utils";

type MultimeterStatProps = {
  label: string;
  value: number | string;
  unit?: string;
  hint?: string;
  className?: string;
  /** Accent the value: `copper` draws attention (e.g. a non-empty queue). */
  tone?: "default" | "copper" | "trace";
  /** Count up to the number when it scrolls into view (landing page only). */
  animate?: boolean;
};

const TONE: Record<NonNullable<MultimeterStatProps["tone"]>, string> = {
  default: "text-foreground",
  copper: "text-copper",
  trace: "text-trace-ink",
};

/**
 * A stat readout styled like a bench multimeter: mono digits, small unit,
 * designator-style label. Used on the landing page and dashboards.
 */
export function MultimeterStat({
  label,
  value,
  unit,
  hint,
  className,
  tone = "default",
  animate = false,
}: MultimeterStatProps) {
  return (
    <div
      className={cn(
        "bg-card/60 flex min-w-0 flex-col gap-1 rounded-xl border px-2.5 py-3 shadow-[inset_0_1px_0_0_color-mix(in_oklab,var(--foreground)_6%,transparent)] sm:px-4 sm:py-3.5",
        className,
      )}
    >
      <span className="num text-muted-foreground truncate text-[11px] font-medium uppercase tracking-[0.14em] sm:tracking-[0.16em]">
        {label}
      </span>
      <span className="flex items-baseline gap-1.5">
        <span
          className={cn(
            "num text-3xl font-semibold tabular-nums leading-none tracking-tight sm:text-[34px]",
            TONE[tone],
          )}
        >
          {typeof value === "number" ? (
            animate ? (
              <CountUp value={value} />
            ) : (
              value.toLocaleString()
            )
          ) : (
            value
          )}
        </span>
        {unit ? <span className="num text-trace-ink text-sm">{unit}</span> : null}
      </span>
      {hint ? <span className="text-muted-foreground text-xs">{hint}</span> : null}
    </div>
  );
}
