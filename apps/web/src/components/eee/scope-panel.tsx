import { cn } from "@/lib/utils";

const W = 400; // one period, px
const H = 220;
const MID = H / 2;
const AMP = 70;

/** Sine path covering four periods so the CSS drift (-50%) loops without a seam. */
function sinePath(phaseDeg: number) {
  const pts: string[] = [];
  const phase = (phaseDeg * Math.PI) / 180;
  for (let x = 0; x <= W * 4; x += 8) {
    const y = MID - AMP * Math.sin((x / W) * 2 * Math.PI - phase);
    pts.push(`${x === 0 ? "M" : "L"}${x},${y.toFixed(1)}`);
  }
  return pts.join(" ");
}

const CHANNELS = [
  { id: "L1", phase: 0, className: "text-primary" },
  { id: "L2", phase: 120, className: "text-copper" },
  { id: "L3", phase: 240, className: "text-trace" },
] as const;

/**
 * Decorative three-phase oscilloscope: a graticule with L1/L2/L3 traces 120° apart drifting across.
 * Pure SVG + CSS; hidden from assistive tech. Motion stops for reduced-motion users globally.
 */
export function ScopePanel({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "bg-card/70 relative overflow-hidden rounded-2xl border shadow-[0_1px_0_0_color-mix(in_oklab,var(--foreground)_6%,transparent)_inset] backdrop-blur-sm",
        className,
      )}
    >
      <div className="flex items-center justify-between border-b px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="bg-success size-1.5 animate-pulse rounded-full" />
          <span className="num text-muted-foreground text-[11px] uppercase tracking-[0.18em]">
            Live · 3-phase
          </span>
        </div>
        <span className="num text-muted-foreground text-[11px] uppercase tracking-[0.18em]">
          50 Hz · 230 V
        </span>
      </div>

      <div className="relative">
        {/* Graticule */}
        <svg
          viewBox={`0 0 ${W * 2} ${H}`}
          preserveAspectRatio="none"
          className="absolute inset-0 size-full"
        >
          {Array.from({ length: 9 }, (_, i) => (
            <line
              key={`v${i}`}
              x1={(i * W * 2) / 8}
              x2={(i * W * 2) / 8}
              y1={0}
              y2={H}
              stroke="currentColor"
              className="text-border"
              strokeWidth={i === 4 ? 1.5 : 1}
            />
          ))}
          {Array.from({ length: 5 }, (_, i) => (
            <line
              key={`h${i}`}
              x1={0}
              x2={W * 2}
              y1={(i * H) / 4}
              y2={(i * H) / 4}
              stroke="currentColor"
              className="text-border"
              strokeWidth={i === 2 ? 1.5 : 1}
            />
          ))}
        </svg>

        {/* Traces: svg is 200% wide and slides left by one half = two periods. */}
        <div className="relative h-[220px] overflow-hidden sm:h-[260px] lg:h-[300px]">
          <svg
            viewBox={`0 0 ${W * 4} ${H}`}
            preserveAspectRatio="none"
            className="absolute inset-y-0 left-0 h-full w-[200%]"
            style={{ animation: "scope-drift 9s linear infinite" }}
          >
            {CHANNELS.map((c) => (
              <path
                key={c.id}
                d={sinePath(c.phase)}
                fill="none"
                stroke="currentColor"
                strokeWidth={2.4}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
                className={c.className}
                opacity={0.95}
              />
            ))}
          </svg>
          <div className="from-card/80 pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r to-transparent" />
          <div className="from-card/80 pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l to-transparent" />
        </div>
      </div>

      <div className="flex items-center gap-5 border-t px-4 py-2.5">
        {CHANNELS.map((c) => (
          <span key={c.id} className="num flex items-center gap-1.5 text-[11px] tracking-wider">
            <span className={cn("size-2 rounded-full bg-current", c.className)} />
            <span className="text-muted-foreground">{c.id}</span>
          </span>
        ))}
        <span className="num text-muted-foreground ml-auto text-[11px] tracking-wider">
          Δφ 120°
        </span>
      </div>
    </div>
  );
}
