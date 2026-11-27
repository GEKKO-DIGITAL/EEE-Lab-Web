"use client";

import { useScroll, useSpring } from "motion/react";
import * as m from "motion/react-m";

/** Thin reading-progress trace pinned to the top edge, like a scope sweep. */
export function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 28, mass: 0.3 });
  return (
    <m.div
      aria-hidden="true"
      style={{ scaleX }}
      className="bg-primary pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 origin-left"
    />
  );
}
