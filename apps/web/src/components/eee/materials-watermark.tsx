import { cn } from "@/lib/utils";

/**
 * A faint "materials" watermark: a fragment of a hexagonal (graphene-like) lattice with two small
 * molecules drifting beside it, echoing the hero lattice and the MRSL mark. Purely decorative and
 * hidden from assistive tech. Place it inside a `relative isolate` parent; it sits behind content
 * and never takes pointer events. Colour follows `currentColor` (default: a whisper of primary).
 */

const BOND = 22;
const SQ3 = Math.sqrt(3);
/** Hexagon centres (column, row) of the lattice fragment: a ragged patch that fades out. */
const CELLS: Array<[number, number]> = [
  [0, 0],
  [1, 0],
  [2, 0],
  [0, 1],
  [1, 1],
  [2, 1],
  [3, 1],
  [1, 2],
  [2, 2],
  [3, 2],
  [2, 3],
  [4, 2],
];

/** Lattice atoms and bonds, deduplicated. Computed once at module load (deterministic). */
const LATTICE = (() => {
  const atoms = new Map<string, [number, number]>();
  const bonds = new Map<string, [number, number, number, number]>();
  const key = (x: number, y: number) => `${Math.round(x)},${Math.round(y)}`;
  for (const [c, r] of CELLS) {
    const cx = 40 + c * BOND * SQ3 + (r % 2 ? (BOND * SQ3) / 2 : 0);
    const cy = 34 + r * BOND * 1.5;
    const pts = Array.from({ length: 6 }, (_, i) => {
      const a = (Math.PI / 3) * i + Math.PI / 6;
      return [cx + BOND * Math.cos(a), cy + BOND * Math.sin(a)] as [number, number];
    });
    pts.forEach((p, i) => {
      atoms.set(key(...p), p);
      const q = pts[(i + 1) % 6]!;
      const k = [key(...p), key(...q)].sort().join("|");
      bonds.set(k, [p[0], p[1], q[0], q[1]]);
    });
  }
  const r1 = (n: number) => Math.round(n * 10) / 10;
  return {
    atoms: [...atoms.values()].map(([x, y]) => [r1(x), r1(y)] as const),
    bonds: [...bonds.values()].map((b) => b.map(r1) as unknown as readonly number[]),
  };
})();

/** Two small molecules: [x, y, r] atoms and index pairs for bonds. */
const MOLECULES: Array<{ atoms: Array<[number, number, number]>; bonds: Array<[number, number]> }> =
  [
    {
      atoms: [
        [300, 40, 6],
        [334, 62, 4],
        [322, 100, 5],
        [362, 40, 3.5],
      ],
      bonds: [
        [0, 1],
        [1, 2],
        [1, 3],
      ],
    },
    {
      atoms: [
        [356, 140, 5],
        [390, 128, 3.5],
        [384, 170, 4],
      ],
      bonds: [
        [0, 1],
        [0, 2],
      ],
    },
  ];

export function MaterialsWatermark({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 420 200"
      fill="none"
      className={cn(
        "materials-watermark text-primary/[0.07] pointer-events-none absolute -z-10 select-none dark:text-sky-200/[0.06]",
        className,
      )}
    >
      <g className="materials-watermark-lattice" stroke="currentColor" strokeWidth="1.2">
        {LATTICE.bonds.map(([x1, y1, x2, y2], i) => (
          <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />
        ))}
        {LATTICE.atoms.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={2.6} fill="currentColor" stroke="none" />
        ))}
      </g>
      <g className="materials-watermark-molecules" stroke="currentColor" strokeWidth="1.6">
        {MOLECULES.map((m, mi) => (
          <g key={mi}>
            {m.bonds.map(([a, b]) => (
              <line
                key={`${a}-${b}`}
                x1={m.atoms[a]![0]}
                y1={m.atoms[a]![1]}
                x2={m.atoms[b]![0]}
                y2={m.atoms[b]![1]}
              />
            ))}
            {m.atoms.map(([x, y, r], i) => (
              <circle key={i} cx={x} cy={y} r={r} fill="currentColor" stroke="none" />
            ))}
          </g>
        ))}
      </g>
    </svg>
  );
}
