"use client";

import "lenis/dist/lenis.css";

import { useEffect } from "react";

/**
 * Inertial smooth scrolling for the public site (Lenis). Skipped for visitors who ask for reduced
 * motion, so they keep native scrolling. Mounted only in the public layout; the member portal
 * has its own scroll regions and stays native.
 *
 * Lenis is loaded lazily once the browser is idle, so it stays out of the first-load bundle and
 * never competes with hydration or the first paint.
 */
export function SmoothScroll() {
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let lenis: { destroy: () => void } | null = null;
    let cancelled = false;

    const start = async () => {
      if (cancelled || lenis || mq.matches) return;
      const { default: Lenis } = await import("lenis");
      if (cancelled || lenis || mq.matches) return;
      lenis = new Lenis({ duration: 1.1, smoothWheel: true, autoRaf: true });
    };
    const stop = () => {
      lenis?.destroy();
      lenis = null;
    };
    const sync = () => (mq.matches ? stop() : void start());

    const hasIdle = typeof window.requestIdleCallback === "function";
    const idle = hasIdle
      ? window.requestIdleCallback(() => void start(), { timeout: 2000 })
      : globalThis.setTimeout(() => void start(), 200);
    mq.addEventListener("change", sync);
    return () => {
      cancelled = true;
      if (hasIdle) window.cancelIdleCallback(idle as number);
      else globalThis.clearTimeout(idle);
      mq.removeEventListener("change", sync);
      stop();
    };
  }, []);

  return null;
}
