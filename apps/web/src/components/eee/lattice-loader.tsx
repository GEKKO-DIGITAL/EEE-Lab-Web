import { cn } from "@/lib/utils";

type LatticeAtom = {
  id: string;
  x: number;
  y: number;
  r: number;
  /** Radial wave delay in seconds (distance from crystal centre). */
  delay: number;
  accent: boolean;
};

type LatticeBond = {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  delay: number;
};

/**
 * Deterministic 2D hexagonal (graphene-like) crystal cluster centred at (0, 0).
 * Atoms and bonds carry a radial phase delay so a smooth phonon pulse ripples
 * outward from the core hexagon during auth transitions.
 */
function buildCrystalCluster() {
  const a = 18; // bond length in viewBox units
  const dx = a * Math.sqrt(3);
  const dy = a * 1.5;
  const rx = 68;
  const ry = 42;
  const seen = new Map<string, number>();
  const raw: Array<{ x: number; y: number; dist: number; sublattice: 0 | 1 }> = [];

  for (let row = -3; row <= 3; row++) {
    for (let col = -4; col <= 4; col++) {
      const cx = col * dx + (row % 2 !== 0 ? dx / 2 : 0);
      const cy = row * dy;
      const pair: ReadonlyArray<readonly [number, number, 0 | 1]> = [
        [cx, cy - a / 2, 0],
        [cx, cy + a / 2, 1],
      ];
      for (const [x, y, sub] of pair) {
        if ((x / rx) ** 2 + (y / ry) ** 2 > 1) continue;
        const key = `${Math.round(x * 10)}:${Math.round(y * 10)}`;
        if (seen.has(key)) continue;
        seen.set(key, raw.length);
        raw.push({ x, y, dist: Math.hypot(x, y), sublattice: sub });
      }
    }
  }

  const maxDist = Math.max(1, ...raw.map((p) => p.dist));
  const round1 = (n: number) => Math.round(n * 10) / 10;

  const atoms: LatticeAtom[] = raw.map((p, i) => ({
    id: `a${i}`,
    x: round1(p.x),
    y: round1(p.y),
    r: p.dist < a * 1.1 ? 3.2 : p.dist < a * 2.2 ? 2.6 : 2.1,
    delay: Math.round((p.dist / maxDist) * 0.9 * 100) / 100,
    accent: p.sublattice === 1,
  }));

  const bonds: LatticeBond[] = [];
  for (let i = 0; i < raw.length; i++) {
    for (let j = i + 1; j < raw.length; j++) {
      const p = raw[i]!;
      const q = raw[j]!;
      if (Math.hypot(p.x - q.x, p.y - q.y) < a * 1.08) {
        const midDist = Math.hypot((p.x + q.x) / 2, (p.y + q.y) / 2);
        bonds.push({
          id: `b${i}-${j}`,
          x1: round1(p.x),
          y1: round1(p.y),
          x2: round1(q.x),
          y2: round1(q.y),
          delay: Math.round((midDist / maxDist) * 0.9 * 100) / 100,
        });
      }
    }
  }

  return { atoms, bonds };
}

const CLUSTER = buildCrystalCluster();

/**
 * Animated hexagonal crystal lattice loader matching MRSL's graphene/materials identity.
 * Pure SVG + CSS keyframes; falls back to a calm static crystal under prefers-reduced-motion.
 */
export function LatticeLoader({ className }: { className?: string }) {
  return (
    <svg
      viewBox="-80 -50 160 100"
      aria-hidden="true"
      className={cn("lattice-loader block h-20 w-32 overflow-visible", className)}
    >
      <circle className="lattice-loader-ring" cx="0" cy="0" r="14" />
      <g className="lattice-loader-bonds" strokeLinecap="round">
        {CLUSTER.bonds.map((b) => (
          <line
            key={b.id}
            x1={b.x1}
            y1={b.y1}
            x2={b.x2}
            y2={b.y2}
            style={{ "--ld": `${b.delay}s` } as React.CSSProperties}
          />
        ))}
      </g>
      <g className="lattice-loader-atoms">
        {CLUSTER.atoms.map((a) => (
          <circle
            key={a.id}
            cx={a.x}
            cy={a.y}
            r={a.r}
            data-accent={a.accent ? "true" : undefined}
            style={{ "--ld": `${a.delay}s` } as React.CSSProperties}
          />
        ))}
      </g>
    </svg>
  );
}
