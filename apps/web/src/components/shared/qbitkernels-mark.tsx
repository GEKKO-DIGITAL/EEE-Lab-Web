/**
 * QbitKernels mark (the developer's logo), drawn as inline SVG so it inherits the text colour.
 * Hovering the surrounding `.qk-credit` link plays the beat, ripple and scan from qbitkernels.com.
 */
const DOTS: Array<[number, number, number, number]> = [
  // cx, cy, r, beat delay step
  [76, 76, 6, 2],
  [100, 76, 8.5, 1],
  [124, 76, 6, 2],
  [76, 100, 8.5, 1],
  [124, 100, 8.5, 1],
  [76, 124, 6, 2],
  [100, 124, 8.5, 1],
];

export function QbitKernelsMark({ className }: { className?: string }) {
  return (
    <svg
      className={`qk-mark ${className ?? ""}`}
      viewBox="20 20 168 168"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <circle
        className="qk-ring"
        cx="100"
        cy="100"
        r="72"
        pathLength={1}
        transform="rotate(-90 100 100)"
      />
      {DOTS.map(([cx, cy, r, k]) => (
        <circle
          key={`${cx}-${cy}`}
          className="qk-dot"
          cx={cx}
          cy={cy}
          r={r}
          style={{ "--k": k } as React.CSSProperties}
        />
      ))}
      <circle className="qk-core" cx="100" cy="100" r="13" />
      <circle className="qk-pulse" cx="100" cy="100" r="12" />
      <path className="qk-handle" d="M134 134 L178 178" pathLength={1} />
    </svg>
  );
}
