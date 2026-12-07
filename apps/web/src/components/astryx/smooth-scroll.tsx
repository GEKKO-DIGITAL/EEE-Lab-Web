"use client";

import "lenis/dist/lenis.css";

import { useEffect, useState } from "react";
import { ReactLenis } from "lenis/react";

/**
 * Inertial smooth scrolling for the public site (Lenis). Skipped for visitors who ask for reduced
 * motion, so they keep native scrolling. Mounted only in the public layout; the member portal
 * has its own scroll regions and stays native.
 */
export function SmoothScroll() {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setEnabled(!mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  if (!enabled) return null;
  return <ReactLenis root options={{ duration: 1.1, smoothWheel: true }} />;
}
