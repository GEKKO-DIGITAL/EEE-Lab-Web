"use client";

import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

/** Flips after the first client mount so only later route changes animate. */
let hasHydrated = false;

/**
 * Gentle fade-and-rise for a page's content on client navigation. Rendered
 * by `template.tsx` (which remounts on every route change). The first load
 * is never animated, so it adds nothing to the initial paint or Lighthouse
 * timings. Reduced-motion users get no animation (global CSS rule).
 */
export function PageTransition({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const [animate] = useState(() => hasHydrated);
  useEffect(() => {
    hasHydrated = true;
  }, []);
  return <div className={cn(animate && "animate-page-in", className)}>{children}</div>;
}
