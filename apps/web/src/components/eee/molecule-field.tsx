import { cn } from "@/lib/utils";

/** Decorative bonded-atom network (echoes the MRSL logo). Purely visual: hidden from assistive tech. */
export function MoleculeField({ className }: { className?: string }) {
  const nodes: Array<[number, number, number]> = [
    [90, 70, 9],
    [210, 130, 6],
    [330, 60, 11],
    [440, 160, 7],
    [150, 250, 7],
    [290, 230, 13],
    [410, 310, 8],
    [60, 340, 6],
    [220, 360, 9],
    [350, 420, 6],
  ];
  const bonds: Array<[number, number]> = [
    [0, 1],
    [1, 2],
    [2, 3],
    [1, 4],
    [1, 5],
    [5, 3],
    [5, 6],
    [4, 7],
    [4, 8],
    [5, 8],
    [8, 9],
    [6, 9],
  ];
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 520 480"
      className={cn("pointer-events-none", className)}
      fill="none"
    >
      <g stroke="currentColor" strokeWidth="1.5" opacity="0.45">
        {bonds.map(([a, b]) => (
          <line
            key={`${a}-${b}`}
            x1={nodes[a]![0]}
            y1={nodes[a]![1]}
            x2={nodes[b]![0]}
            y2={nodes[b]![1]}
          />
        ))}
      </g>
      <g fill="currentColor">
        {nodes.map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r} opacity={i % 3 === 0 ? 0.9 : 0.5} />
        ))}
      </g>
    </svg>
  );
}
