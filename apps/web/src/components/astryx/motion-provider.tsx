"use client";

import { domAnimation, LazyMotion, MotionConfig } from "motion/react";

/**
 * One motion runtime for the whole app. `LazyMotion` ships only the DOM animation features (a
 * fraction of the full bundle) and `reducedMotion="user"` makes every animation honour the OS
 * "reduce motion" setting. Use the `m.*` components from `motion/react-m`, never `motion.*`.
 */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}
