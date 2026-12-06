"use client";

import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

type Atom = { x: number; y: number; ox: number; oy: number; vx: number; vy: number; ph: number };

const REST: [number, number, number] = [141, 187, 255];
const GLOW: [number, number, number] = [245, 166, 35];

type Props = {
  className?: string;
  /** Bond length in CSS px. Smaller = finer mesh. */
  bond?: number;
  /** Cursor influence radius in CSS px. */
  reach?: number;
  /** Cool resting colour (r,g,b). */
  rest?: [number, number, number];
  /** Warm highlight colour near the pointer (r,g,b). */
  glow?: [number, number, number];
};

/**
 * A graphene-style honeycomb lattice that reacts to the pointer: atoms are pushed away and spring
 * back, bonds and atoms warm up near the cursor, and ripple rings follow it. Fills its positioned
 * parent and listens on that parent, so text above it stays clickable. The loop sleeps when the
 * lattice is off-screen, the tab is hidden, or the visitor prefers reduced motion (then a single
 * static frame is drawn).
 */
export function LatticeCanvas({
  className,
  bond = 26,
  reach = 140,
  rest = REST,
  glow = GLOW,
}: Props) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const host = canvas?.parentElement;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !host || !ctx) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let W = 0;
    let H = 0;
    let atoms: Atom[] = [];
    let bonds: Array<[number, number]> = [];
    const mouse = { x: -9999, y: -9999 };
    let t = 0;
    let raf = 0;
    let visible = true;

    const rgba = (c: number[], a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

    function build() {
      const dx = bond * Math.sqrt(3);
      const dy = bond * 1.5;
      const index = new Map<string, number>();
      const seen = new Set<string>();
      atoms = [];
      bonds = [];
      const add = (x: number, y: number) => {
        const key = `${Math.round(x)},${Math.round(y)}`;
        let i = index.get(key);
        if (i === undefined) {
          i = atoms.length;
          index.set(key, i);
          atoms.push({ x, y, ox: x, oy: y, vx: 0, vy: 0, ph: Math.random() * Math.PI * 2 });
        }
        return i;
      };
      const link = (a: number, b: number) => {
        const k = a < b ? `${a}-${b}` : `${b}-${a}`;
        if (!seen.has(k)) {
          seen.add(k);
          bonds.push([a, b]);
        }
      };
      const cols = Math.ceil((W + dx * 4) / dx) + 2;
      const rows = Math.ceil((H + dy * 4) / dy) + 2;
      for (let r = -1; r < rows; r++) {
        for (let c = -1; c < cols; c++) {
          const ax = c * dx + (r % 2 !== 0 ? dx / 2 : 0) - dx;
          const ay = r * dy - dy;
          const a = add(ax, ay);
          link(a, add(ax, ay + bond));
          link(a, add(ax - dx / 2, ay - bond / 2));
          link(a, add(ax + dx / 2, ay - bond / 2));
        }
      }
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = host!.clientWidth;
      H = host!.clientHeight;
      canvas!.width = Math.round(W * dpr);
      canvas!.height = Math.round(H * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      build();
      frame(false);
    }

    function frame(animate: boolean) {
      ctx!.clearRect(0, 0, W, H);
      t += 0.018;
      const { x: mx, y: my } = mouse;

      if (animate) {
        for (const a of atoms) {
          const ddx = a.ox - mx;
          const ddy = a.oy - my;
          const dist = Math.hypot(ddx, ddy) || 1;
          const f = Math.max(0, 1 - dist / reach);
          if (f > 0) {
            a.vx += (ddx / dist) * f * 0.5;
            a.vy += (ddy / dist) * f * 0.5;
          }
          a.vx = (a.vx + (a.ox - a.x) * 0.09) * 0.8;
          a.vy = (a.vy + (a.oy - a.y) * 0.09) * 0.8;
          a.x += a.vx;
          a.y += a.vy;
        }
      }

      for (const [i, j] of bonds) {
        const a = atoms[i]!;
        const b = atoms[j]!;
        const g = animate
          ? Math.max(0, 1 - Math.hypot((a.x + b.x) / 2 - mx, (a.y + b.y) / 2 - my) / reach)
          : 0;
        ctx!.beginPath();
        ctx!.moveTo(a.x, a.y);
        ctx!.lineTo(b.x, b.y);
        ctx!.strokeStyle = g > 0.04 ? rgba(glow, 0.18 + g * 0.7) : rgba(rest, 0.2);
        ctx!.lineWidth = g > 0.04 ? 0.8 + g * 2.2 : 0.8;
        ctx!.stroke();
      }

      for (const a of atoms) {
        const prox = animate ? Math.max(0, 1 - Math.hypot(a.x - mx, a.y - my) / reach) : 0;
        const pulse = animate ? Math.sin(t * 1.3 + a.ph) * 0.5 + 0.5 : 0.4;
        const r = 1.6 + prox * 4 + pulse * 0.7;
        if (prox > 0.05) {
          const grd = ctx!.createRadialGradient(a.x, a.y, 0, a.x, a.y, r * 5);
          grd.addColorStop(0, rgba(glow, prox * 0.28));
          grd.addColorStop(1, rgba(glow, 0));
          ctx!.beginPath();
          ctx!.arc(a.x, a.y, r * 5, 0, Math.PI * 2);
          ctx!.fillStyle = grd;
          ctx!.fill();
        }
        ctx!.beginPath();
        ctx!.arc(a.x, a.y, r, 0, Math.PI * 2);
        ctx!.fillStyle =
          prox > 0.05 ? rgba(glow, 0.65 + prox * 0.35) : rgba(rest, 0.3 + pulse * 0.22);
        ctx!.fill();
      }

      if (animate && mx > 0 && mx < W && my > 0 && my < H) {
        const r1 = 44 + Math.sin(t * 3.5) * 9;
        for (const [r, a, w] of [
          [r1, 0.45, 1.2],
          [r1 * 1.65, 0.15, 0.8],
        ] as const) {
          ctx!.beginPath();
          ctx!.arc(mx, my, r, 0, Math.PI * 2);
          ctx!.strokeStyle = rgba(glow, a);
          ctx!.lineWidth = w;
          ctx!.stroke();
        }
        ctx!.beginPath();
        ctx!.arc(mx, my, 3, 0, Math.PI * 2);
        ctx!.fillStyle = rgba(glow, 0.85);
        ctx!.fill();
      }
    }

    function loop() {
      raf = 0;
      if (!visible || document.hidden) return;
      frame(true);
      raf = requestAnimationFrame(loop);
    }
    const wake = () => {
      if (!raf && !reduce && visible && !document.hidden) raf = requestAnimationFrame(loop);
    };

    const track = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      mouse.x = e.clientX - r.left;
      mouse.y = e.clientY - r.top;
    };
    const clear = () => {
      mouse.x = mouse.y = -9999;
    };

    resize();
    const ro = new ResizeObserver(() => resize());
    ro.observe(host);
    const io = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      if (visible) wake();
    });
    io.observe(host);

    if (!reduce) {
      host.addEventListener("pointermove", track, { passive: true });
      host.addEventListener("pointerleave", clear);
      host.addEventListener("pointercancel", clear);
      document.addEventListener("visibilitychange", wake);
      wake();
    }
    return () => {
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      host.removeEventListener("pointermove", track);
      host.removeEventListener("pointerleave", clear);
      host.removeEventListener("pointercancel", clear);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [bond, reach, rest, glow]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 size-full", className)}
    />
  );
}
