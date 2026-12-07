"use client";

import { useEffect } from "react";

/**
 * Feeds the pointer position to `.glow-card` elements as `--mx` / `--my`, so their CSS spotlight
 * follows the cursor. One delegated listener for the whole page; mouse only, and skipped for
 * visitors who prefer reduced motion.
 */
export function PointerGlow() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let card: HTMLElement | null = null;
    let raf = 0;
    let x = 0;
    let y = 0;
    const paint = () => {
      raf = 0;
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${x - r.left}px`);
      card.style.setProperty("--my", `${y - r.top}px`);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const target = e.target instanceof Element ? e.target : null;
      card = target?.closest<HTMLElement>(".glow-card") ?? null;
      x = e.clientX;
      y = e.clientY;
      if (card && !raf) raf = requestAnimationFrame(paint);
    };
    document.addEventListener("pointermove", move, { passive: true });
    return () => {
      document.removeEventListener("pointermove", move);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
  return null;
}
