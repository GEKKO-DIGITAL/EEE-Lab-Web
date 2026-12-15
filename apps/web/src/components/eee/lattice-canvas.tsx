"use client";

import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

type RGB = [number, number, number];
/** `sx/sy` and `vx/vy`: the spring offset and velocity the pointer gives an atom. */
type Atom = {
  ox: number;
  oy: number;
  x: number;
  y: number;
  ph: number;
  /** Assembly progress 0..1 while the lattice builds itself after the intro (1 = in place). */
  p: number;
  sx: number;
  sy: number;
  vx: number;
  vy: number;
};
type Phonon = { x: number; y: number; t0: number };

/** Watermark-quiet: faint blue-white at rest, a soft gold hint under the pointer. */
const REST: RGB = [190, 212, 255];
const HIGHLIGHT: RGB = [247, 205, 112];
/** The warm glow that follows the pointer (same gold as the brand accent). */
const GLOW: RGB = [245, 166, 35];
/** Glow radius as a share of `reach`: kept small so it reads as a hint, not a spotlight. */
const GLOW_SPAN = 0.5;
/** Pointer push radius as a share of `reach`, and its strength (px per frame at the centre). */
const PUSH_SPAN = 0.7;
const PUSH = 0.3;
/** Bond spring stiffness and velocity damping per 60 fps frame. */
const SPRING = 0.09;
const DAMPING = 0.8;
/** Intro handover: assembly wave speed (px per ms) and how long each atom takes to settle. */
const BUILD_SPEED = 1.5;
const BUILD_SETTLE = 650;
/** Number of glow levels drawn as one batched path each. */
const GLOW_LEVELS = 5;
/** Twinkle levels for the resting atoms (each atom pulses on its own phase). */
const TWINKLE_LEVELS = 4;

/** Strain (bond length change / rest length) that saturates the colour map. */
const STRAIN_SCALE = 0.1;
/** Number of strain buckets drawn as one batched path each. */
const BUCKETS = 9;

type Props = {
  className?: string;
  /** Bond length in CSS px. Smaller = finer mesh. */
  bond?: number;
  /** Pointer response radius in CSS px (the push and glow use a share of it). */
  reach?: number;
};

/**
 * A graphene-style crystal that responds to the pointer like a soft probe.
 *
 * - Hover: atoms near the pointer are nudged aside and spring back on their bonds; bonds brighten
 *   in proportion to their actual strain (one calm colour family).
 * - Hover also warms a small patch around the pointer: nearby bonds and atoms turn gold and a
 *   faint ring follows the cursor. Kept deliberately small and soft.
 * - First visit: assembles itself as the intro hands over (see `assembly`).
 * - Click / tap: excites a phonon, a damped displacement wave that travels through the crystal.
 * - At rest the atoms show a faint thermal vibration and twinkle softly, each on its own phase.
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
    /**
     * Intro handover. If the first-visit intro is playing when the lattice mounts, the lattice
     * stays empty under it and, the moment the mark starts flying to the header, assembles
     * itself in a wave from the screen centre (where the mark was): atoms fly in from scattered
     * positions and settle, bonds form as both ends arrive. `t0` is null while waiting.
     */
    const html = document.documentElement;
    let assembly: { t0: number | null; x: number; y: number; end: number } | null =
      !reduce && html.classList.contains("intro-play") ? { t0: null, x: 0, y: 0, end: 0 } : null;
    let watch: MutationObserver | null = null;
    const startBuild = () => {
      if (!assembly || assembly.t0 !== null) return;
      const rect = canvas.getBoundingClientRect();
      assembly.x = window.innerWidth / 2 - rect.left;
      assembly.y = window.innerHeight / 2 - rect.top;
      const far = Math.max(
        Math.hypot(assembly.x, assembly.y),
        Math.hypot(W - assembly.x, assembly.y),
        Math.hypot(assembly.x, H - assembly.y),
        Math.hypot(W - assembly.x, H - assembly.y),
      );
      assembly.end = far / BUILD_SPEED + BUILD_SETTLE;
      assembly.t0 = performance.now();
      watch?.disconnect();
      watch = null;
    };
    if (assembly) {
      const check = () => {
        if (html.classList.contains("intro-docking") || !html.classList.contains("intro-play"))
          startBuild();
      };
      watch = new MutationObserver(check);
      watch.observe(html, { attributes: true, attributeFilter: ["class"] });
      check();
    }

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
        stroke: rgba(mix(REST, HIGHLIGHT, Math.min(1, k * 1.4)), 0.06 + k * 0.16),
        width: 0.6 + k * 0.4,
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
          atoms.push({
            ox: x,
            oy: y,
            x,
            y,
            ph: Math.random() * Math.PI * 2,
            p: 1,
            sx: 0,
            sy: 0,
            vx: 0,
            vy: 0,
          });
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

    /**
     * Springy pointer response: atoms near the cursor are nudged away and spring back on their
     * bonds with a little overshoot, then settle. Stepped in 60 fps units so the feel does not
     * depend on the display's refresh rate.
     */
    function push(dt: number) {
      const steps = Math.max(1, Math.min(4, Math.round(dt / 16.7)));
      const R = reach * PUSH_SPAN;
      const R2 = R * R;
      const on = pointer.inside;
      for (let n = 0; n < steps; n++) {
        for (const a of atoms) {
          if (on) {
            const dx = a.ox + a.sx - pointer.x;
            const dy = a.oy + a.sy - pointer.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < R2) {
              const d = Math.sqrt(d2) || 1;
              const f = (1 - d / R) * PUSH;
              a.vx += (dx / d) * f;
              a.vy += (dy / d) * f;
            }
          }
          if (a.vx === 0 && a.vy === 0 && a.sx === 0 && a.sy === 0) continue;
          a.vx = (a.vx - a.sx * SPRING) * DAMPING;
          a.vy = (a.vy - a.sy * SPRING) * DAMPING;
          a.sx += a.vx;
          a.sy += a.vy;
          if (Math.abs(a.sx) + Math.abs(a.sy) + Math.abs(a.vx) + Math.abs(a.vy) < 0.002)
            a.sx = a.sy = a.vx = a.vy = 0;
        }
      }
    }

    /** Place every atom from the displacement field at time `now` (ms). */
    function displace(now: number, animate: boolean, dt: number) {
      if (animate) push(dt);
      const speed = 0.42; // phonon front, px per ms
      const live = phonons.filter((p) => now - p.t0 < 2600);
      phonons.length = 0;
      phonons.push(...live);
      const t = now / 1000;
      let elapsed = -1;
      if (assembly) {
        if (assembly.t0 === null) elapsed = -Infinity;
        else if (now - assembly.t0 > assembly.end) assembly = null;
        else elapsed = now - assembly.t0;
      }
      for (const a of atoms) {
        let ux = 0;
        let uy = 0;
        if (assembly) {
          // Assembly: the wave reaches an atom by its distance from the origin, then it settles
          // from a scattered position with a slight overshoot (ease-out-back).
          const d = Math.hypot(a.ox - assembly.x, a.oy - assembly.y);
          const k = Math.max(0, Math.min(1, (elapsed - d / BUILD_SPEED) / BUILD_SETTLE));
          a.p = k;
          const c = 1.4;
          const e = k === 0 ? 0 : 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2);
          const spread = (1 - e) * bond * 2.4;
          ux += Math.cos(a.ph * 7) * spread;
          uy += Math.sin(a.ph * 5) * spread;
        } else a.p = 1;
        if (animate) {
          // Thermal vibration: tiny, out of phase per atom.
          ux += Math.sin(t * 2.1 + a.ph) * 0.22;
          uy += Math.cos(t * 1.7 + a.ph * 1.3) * 0.22;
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
        a.x = a.ox + ux + a.sx;
        a.y = a.oy + uy + a.sy;
      }
    }

    function frame(now: number, animate: boolean) {
      const dt = Math.min(64, now - last);
      last = now;
      // Ease the glow centre towards the pointer, fading in on enter and out on leave.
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

      displace(now, animate, dt);
      ctx!.clearRect(0, 0, W, H);

      // Bonds, batched by strain bucket.
      const paths = palette.map(() => new Path2D());
      for (const [i, j] of bonds) {
        const a = atoms[i]!;
        const b = atoms[j]!;
        if (a.p < 0.35 || b.p < 0.35) continue; // bond forms once both atoms have arrived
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

      // Atoms: each twinkles slowly on its own phase (static frame: all at rest level).
      const t = now / 1000;
      const dots = Array.from({ length: TWINKLE_LEVELS }, () => new Path2D());
      for (const a of atoms) {
        const pulse = animate ? Math.sin(t * 1.3 + a.ph * 3) * 0.5 + 0.5 : 0.3;
        const k = Math.min(TWINKLE_LEVELS - 1, Math.floor(pulse * TWINKLE_LEVELS));
        if (a.p <= 0) continue;
        const r = (1 + (k / (TWINKLE_LEVELS - 1)) * 0.6) * (a.p < 1 ? 0.4 + a.p * 0.6 : 1);
        dots[k]!.moveTo(a.x + r, a.y);
        dots[k]!.arc(a.x, a.y, r, 0, Math.PI * 2);
      }
      dots.forEach((path, k) => {
        ctx!.fillStyle = rgba(REST, 0.08 + (k / (TWINKLE_LEVELS - 1)) * 0.16);
        ctx!.fill(path);
      });

      if (animate && tip.depth > 0.02) glow(now);
    }

    /** Gold warmth around the pointer, faded in and out with the pointer. */
    function glow(now: number) {
      const R = reach * GLOW_SPAN;
      const R2 = R * R;
      const depth = tip.depth;
      const near = (x: number, y: number) => {
        const dx = x - tip.x;
        const dy = y - tip.y;
        const d2 = dx * dx + dy * dy;
        return d2 >= R2 ? 0 : 1 - Math.sqrt(d2) / R;
      };

      // Bonds: batched by glow level.
      const levels = Array.from({ length: GLOW_LEVELS }, () => new Path2D());
      for (const [i, j] of bonds) {
        const a = atoms[i]!;
        const b = atoms[j]!;
        const g = near((a.x + b.x) / 2, (a.y + b.y) / 2);
        if (g < 0.05) continue;
        const k = Math.min(GLOW_LEVELS - 1, Math.floor(g * GLOW_LEVELS));
        levels[k]!.moveTo(a.x, a.y);
        levels[k]!.lineTo(b.x, b.y);
      }
      levels.forEach((path, k) => {
        const g = (k + 1) / GLOW_LEVELS;
        ctx!.strokeStyle = rgba(GLOW, (0.05 + g * 0.25) * depth);
        ctx!.lineWidth = 0.6 + g * 0.6;
        ctx!.stroke(path);
      });

      // Atoms: a small gold core with a soft halo.
      for (const a of atoms) {
        const g = near(a.x, a.y);
        if (g < 0.08) continue;
        const r = 1.1 + g * 0.8;
        const halo = r * 2.8;
        const grd = ctx!.createRadialGradient(a.x, a.y, 0, a.x, a.y, halo);
        grd.addColorStop(0, rgba(GLOW, g * 0.12 * depth));
        grd.addColorStop(1, rgba(GLOW, 0));
        ctx!.fillStyle = grd;
        ctx!.beginPath();
        ctx!.arc(a.x, a.y, halo, 0, Math.PI * 2);
        ctx!.fill();
        ctx!.fillStyle = rgba(GLOW, (0.2 + g * 0.3) * depth);
        ctx!.beginPath();
        ctx!.arc(a.x, a.y, r, 0, Math.PI * 2);
        ctx!.fill();
      }

      // One faint breathing ring at the pointer.
      ctx!.beginPath();
      ctx!.arc(tip.x, tip.y, 13 + Math.sin(now / 280) * 2, 0, Math.PI * 2);
      ctx!.strokeStyle = rgba(GLOW, 0.14 * depth);
      ctx!.lineWidth = 0.8;
      ctx!.stroke();
    }

    // The first-visit intro covers the hero until it starts docking; drawing under it only steals
    // main-thread time from the intro animation, so the loop waits for the page to show through.
    const covered = () =>
      html.classList.contains("intro-play") && !html.classList.contains("intro-docking");

    function loop(now: number) {
      raf = 0;
      if (!visible || document.hidden || covered()) return;
      frame(now, true);
      raf = requestAnimationFrame(loop);
    }
    const wake = () => {
      if (!raf && !reduce && visible && !document.hidden && !covered()) {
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

    const uncover = new MutationObserver(() => {
      if (!covered()) {
        uncover.disconnect();
        wake();
      }
    });
    if (covered()) uncover.observe(html, { attributes: true, attributeFilter: ["class"] });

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
      watch?.disconnect();
      uncover.disconnect();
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
