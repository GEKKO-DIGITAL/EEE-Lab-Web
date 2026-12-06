"use client";

import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

type Node = { x: number; y: number; r: number };

const NODES: Node[] = [
  { x: 90, y: 70, r: 9 },
  { x: 210, y: 130, r: 6 },
  { x: 330, y: 60, r: 11 },
  { x: 440, y: 160, r: 7 },
  { x: 150, y: 250, r: 7 },
  { x: 290, y: 230, r: 13 },
  { x: 410, y: 310, r: 8 },
  { x: 60, y: 340, r: 6 },
  { x: 220, y: 360, r: 9 },
  { x: 350, y: 420, r: 6 },
];
const BONDS: Array<[number, number]> = [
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

const REACH = 150; // svg units within which the cursor pulls atoms
const PULL = 0.22; // fraction of the distance an atom leans toward the cursor
const EASE = 0.12;

/**
 * The MRSL molecule network, alive: atoms lean toward the cursor like a bonded cluster being
 * probed, bonds near it brighten, and everything springs back when it leaves. Positions are written
 * straight to the SVG from one rAF loop (no React state). Static for touch input and when the
 * visitor prefers reduced motion. Listens on `window`, so it works behind overlaid content.
 */
export function InteractiveMolecule({ className }: { className?: string }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const circles = useRef<Array<SVGCircleElement | null>>([]);
  const lines = useRef<Array<SVGLineElement | null>>([]);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const pos = NODES.map((n) => ({ x: n.x, y: n.y }));
    let target: { x: number; y: number } | null = null;
    let raf = 0;

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const r = svg.getBoundingClientRect();
      if (r.width === 0) return;
      const scale = 520 / r.width;
      target = { x: (e.clientX - r.left) * scale, y: (e.clientY - r.top) * scale };
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const onLeave = () => {
      target = null;
      if (!raf) raf = requestAnimationFrame(tick);
    };

    function tick() {
      raf = 0;
      let moving = false;
      const glow: number[] = [];
      NODES.forEach((n, i) => {
        let tx = n.x;
        let ty = n.y;
        let near = 0;
        if (target) {
          const dx = target.x - n.x;
          const dy = target.y - n.y;
          const d = Math.hypot(dx, dy);
          if (d < REACH) {
            const k = (1 - d / REACH) * PULL;
            tx += dx * k;
            ty += dy * k;
            near = 1 - d / REACH;
          }
        }
        const p = pos[i]!;
        p.x += (tx - p.x) * EASE;
        p.y += (ty - p.y) * EASE;
        if (Math.abs(tx - p.x) > 0.05 || Math.abs(ty - p.y) > 0.05) moving = true;
        glow[i] = near;
        const c = circles.current[i];
        if (c) {
          c.setAttribute("cx", p.x.toFixed(2));
          c.setAttribute("cy", p.y.toFixed(2));
          c.setAttribute("r", (n.r * (1 + near * 0.35)).toFixed(2));
          c.style.opacity = String(Math.min(1, (i % 3 === 0 ? 0.9 : 0.5) + near * 0.5));
        }
      });
      BONDS.forEach(([a, b], i) => {
        const l = lines.current[i];
        if (!l) return;
        l.setAttribute("x1", pos[a]!.x.toFixed(2));
        l.setAttribute("y1", pos[a]!.y.toFixed(2));
        l.setAttribute("x2", pos[b]!.x.toFixed(2));
        l.setAttribute("y2", pos[b]!.y.toFixed(2));
        l.style.opacity = String(0.45 + Math.max(glow[a]!, glow[b]!) * 0.55);
      });
      // Idle once the atoms have settled; the next pointer move restarts the loop.
      if (moving) raf = requestAnimationFrame(tick);
    }

    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <svg
      ref={svgRef}
      aria-hidden="true"
      viewBox="0 0 520 480"
      className={cn("pointer-events-none", className)}
      fill="none"
    >
      <g stroke="currentColor" strokeWidth="1.5">
        {BONDS.map(([a, b], i) => (
          <line
            key={`${a}-${b}`}
            ref={(el) => {
              lines.current[i] = el;
            }}
            x1={NODES[a]!.x}
            y1={NODES[a]!.y}
            x2={NODES[b]!.x}
            y2={NODES[b]!.y}
            opacity={0.45}
          />
        ))}
      </g>
      <g fill="currentColor">
        {NODES.map((n, i) => (
          <circle
            key={i}
            ref={(el) => {
              circles.current[i] = el;
            }}
            cx={n.x}
            cy={n.y}
            r={n.r}
            opacity={i % 3 === 0 ? 0.9 : 0.5}
          />
        ))}
      </g>
    </svg>
  );
}
