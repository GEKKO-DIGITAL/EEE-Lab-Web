"use client";

import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

type RGB = [number, number, number];
type Atom = { ox: number; oy: number; x: number; y: number; ph: number };
type Phonon = { x: number; y: number; t0: number };

/** Navy-and-gold, the classic academic pairing: quiet blue-white at rest, warm gold under strain. */
const REST: RGB = [190, 212, 255];
const HIGHLIGHT: RGB = [247, 205, 112];

/** Strain (bond length change / rest length) that saturates the colour map. */
const STRAIN_SCALE = 0.1;
/** Number of strain buckets drawn as one batched path each. */
const BUCKETS = 9;

type Props = {
  className?: string;
  /** Bond length in CSS px. Smaller = finer mesh. */
  bond?: number;
  /** Indenter radius (Gaussian width) in CSS px. */
  reach?: number;
};

/**
 * A graphene-style crystal that responds to the pointer like a soft probe.
 *
 * - Hover: the pointer presses gently into the lattice with a smooth Gaussian displacement
 *   field; bonds brighten in proportion to their actual strain (one calm colour family).
 * - Click / tap: excites a phonon, a damped displacement wave that travels through the crystal.
 * - At rest the atoms show a faint thermal vibration.
 *
 * Positions come straight from the displacement field (no spring integration), so the motion is
 * smooth and stable at any frame rate. Fills its positioned parent and listens on that parent so
 * text above stays clickable. The loop sleeps when off-screen or the tab is hidden; visitors who
 * prefer reduced motion get one static frame.
 */
export function LatticeCanvas({ className, bond = 17, reach = 110 }: Props) {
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
    const pointer = { x: -9999, y: -9999, inside: false };
    const tip = { x: -9999, y: -9999, depth: 0 };
    const phonons: Phonon[] = [];
    let raf = 0;
    let visible = true;
    let last = performance.now();

    const rgba = (c: RGB, a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
    const mix = (a: RGB, b: RGB, k: number): RGB => [
      Math.round(a[0] + (b[0] - a[0]) * k),
      Math.round(a[1] + (b[1] - a[1]) * k),
      Math.round(a[2] + (b[2] - a[2]) * k),
    ];
    // Bucket 0 = unstrained, last = most strained (either sign): only brightness changes.
    const palette = Array.from({ length: BUCKETS }, (_, i) => {
      const k = i / (BUCKETS - 1);
      return {
        stroke: rgba(mix(REST, HIGHLIGHT, Math.min(1, k * 1.6)), 0.08 + k * 0.5),
        width: 0.6 + k * 0.9,
      };
    });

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
          atoms.push({ ox: x, oy: y, x, y, ph: Math.random() * Math.PI * 2 });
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
      frame(performance.now(), false);
    }

    /** Place every atom from the displacement field at time `now` (ms). */
    function displace(now: number, animate: boolean) {
      const sigma2 = 2 * reach * reach;
      const amp = bond * 0.6 * tip.depth; // indenter strength
      const speed = 0.42; // phonon front, px per ms
      const live = phonons.filter((p) => now - p.t0 < 2600);
      phonons.length = 0;
      phonons.push(...live);
      const t = now / 1000;
      for (const a of atoms) {
        let ux = 0;
        let uy = 0;
        if (animate) {
          // Thermal vibration: tiny, out of phase per atom.
          ux += Math.sin(t * 2.1 + a.ph) * 0.22;
          uy += Math.cos(t * 1.7 + a.ph * 1.3) * 0.22;
          // Indenter: radial Gaussian displacement u_r = A·(r/σ)·exp(−r²/2σ²).
          if (amp > 0.01) {
            const rx = a.ox - tip.x;
            const ry = a.oy - tip.y;
            const r2 = rx * rx + ry * ry;
            if (r2 < sigma2 * 4) {
              const r = Math.sqrt(r2) || 1;
              const u = amp * (r / reach) * Math.exp(-r2 / sigma2);
              ux += (rx / r) * u;
              uy += (ry / r) * u;
            }
          }
          // Phonons: damped radial wave packets.
          for (const p of live) {
            const age = now - p.t0;
            const front = age * speed;
            const rx = a.ox - p.x;
            const ry = a.oy - p.y;
            const r = Math.hypot(rx, ry) || 1;
            const d = r - front;
            if (d > -90 && d < 90) {
              const env = Math.exp(-(d * d) / 1800) * Math.exp(-age / 900);
              const u = Math.sin(d / 9) * bond * 0.28 * env;
              ux += (rx / r) * u;
              uy += (ry / r) * u;
            }
          }
        }
        a.x = a.ox + ux;
        a.y = a.oy + uy;
      }
    }

    function frame(now: number, animate: boolean) {
      const dt = Math.min(64, now - last);
      last = now;
      // Ease the indenter towards the pointer and in or out of the surface.
      const follow = 1 - Math.pow(0.001, dt / 1000);
      if (pointer.inside) {
        if (tip.depth < 0.02) {
          tip.x = pointer.x;
          tip.y = pointer.y;
        }
        tip.x += (pointer.x - tip.x) * Math.min(1, follow * 8);
        tip.y += (pointer.y - tip.y) * Math.min(1, follow * 8);
      }
      tip.depth += ((pointer.inside ? 1 : 0) - tip.depth) * Math.min(1, follow * 3);

      displace(now, animate);
      ctx!.clearRect(0, 0, W, H);

      // Bonds, batched by strain bucket.
      const paths = palette.map(() => new Path2D());
      for (const [i, j] of bonds) {
        const a = atoms[i]!;
        const b = atoms[j]!;
        const strain = Math.hypot(a.x - b.x, a.y - b.y) / bond - 1;
        let s = Math.min(1, Math.abs(strain) / STRAIN_SCALE);
        if (s < 0.25) s = 0; // thermal noise stays quiet
        const k = Math.round(s * (BUCKETS - 1));
        const p = paths[k]!;
        p.moveTo(a.x, a.y);
        p.lineTo(b.x, b.y);
      }
      palette.forEach((style, k) => {
        ctx!.strokeStyle = style.stroke;
        ctx!.lineWidth = style.width;
        ctx!.stroke(paths[k]!);
      });

      // Atoms.
      const dots = new Path2D();
      for (const a of atoms) {
        dots.moveTo(a.x + 1.15, a.y);
        dots.arc(a.x, a.y, 1.15, 0, Math.PI * 2);
      }
      ctx!.fillStyle = rgba(REST, 0.2);
      ctx!.fill(dots);
    }

    function loop(now: number) {
      raf = 0;
      if (!visible || document.hidden) return;
      frame(now, true);
      raf = requestAnimationFrame(loop);
    }
    const wake = () => {
      if (!raf && !reduce && visible && !document.hidden) {
        last = performance.now();
        raf = requestAnimationFrame(loop);
      }
    };

    const local = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const track = (e: PointerEvent) => {
      const p = local(e);
      pointer.x = p.x;
      pointer.y = p.y;
      pointer.inside = e.pointerType === "mouse";
    };
    const leave = () => {
      pointer.inside = false;
    };
    const excite = (e: PointerEvent) => {
      const p = local(e);
      phonons.push({ x: p.x, y: p.y, t0: performance.now() });
      if (phonons.length > 4) phonons.shift();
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
      host.addEventListener("pointerdown", excite, { passive: true });
      host.addEventListener("pointerleave", leave);
      host.addEventListener("pointercancel", leave);
      document.addEventListener("visibilitychange", wake);
      wake();
    }
    return () => {
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      host.removeEventListener("pointermove", track);
      host.removeEventListener("pointerdown", excite);
      host.removeEventListener("pointerleave", leave);
      host.removeEventListener("pointercancel", leave);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [bond, reach]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 size-full", className)}
    />
  );
}
