import { cn } from "@/lib/utils";

type WaveformProps = {
  className?: string;
  /** Animate the trace (respects prefers-reduced-motion through CSS). */
  animate?: boolean;
  /** Draw a faint oscilloscope graticule behind the trace. */
  grid?: boolean;
  /** Which signal to draw. */
  kind?: "sine" | "pulse" | "ecg";
};

const PATHS: Record<NonNullable<WaveformProps["kind"]>, string> = {
  sine: "M0 60 C 40 10, 80 10, 120 60 S 200 110, 240 60 S 320 10, 360 60 S 440 110, 480 60 S 560 10, 600 60 S 680 110, 720 60",
  pulse:
    "M0 90 H60 V30 H120 V90 H180 V30 H240 V90 H300 V30 H360 V90 H420 V30 H480 V90 H540 V30 H600 V90 H660 V30 H720 V90",
  ecg: "M0 60 H70 L85 52 L100 60 H150 L160 20 L172 100 L184 60 H260 L275 52 L290 60 H340 L350 20 L362 100 L374 60 H450 L465 52 L480 60 H530 L540 20 L552 100 L564 60 H640 L655 52 L670 60 H720",
};

/**
 * Decorative oscilloscope-style waveform. Pure SVG, no JS, ~1 KB.
 * Use `text-trace` or `text-primary` to colour it through currentColor.
 */
export function Waveform({
  className,
  animate = true,
  grid = false,
  kind = "sine",
}: WaveformProps) {
  return (
    <svg
      viewBox="0 0 720 120"
      preserveAspectRatio="none"
      aria-hidden="true"
      className={cn("block h-full w-full", className)}
    >
      {grid ? (
        <g className="stroke-current opacity-[0.08]" strokeWidth="1">
          {Array.from({ length: 13 }, (_, i) => (
            <line key={`v${i}`} x1={i * 60} y1="0" x2={i * 60} y2="120" />
          ))}
          {Array.from({ length: 5 }, (_, i) => (
            <line key={`h${i}`} x1="0" y1={i * 30} x2="720" y2={i * 30} />
          ))}
        </g>
      ) : null}
      <path
        d={PATHS[kind]}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={animate ? "260 140" : undefined}
        className={cn(animate && "animate-trace")}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
