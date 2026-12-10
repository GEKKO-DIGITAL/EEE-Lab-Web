"use client";

import { useCallback, useRef } from "react";

import { cn } from "@/lib/utils";

/**
 * Pointer-follow glow. Writes `--mx/--my` straight onto the element (no React state), and the glow
 * itself is a CSS radial gradient, so hovering a grid of cards costs nothing per frame in React.
 * Use `variant="card"` around cards and `variant="hero"` as a large ambient light on a section.
 */
export function Spotlight({
  children,
  className,
  variant = "card",
}: {
  children?: React.ReactNode;
  className?: string;
  variant?: "card" | "hero";
}) {
  const ref = useRef<HTMLDivElement>(null);

  const onMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || e.pointerType === "touch") return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${e.clientX - r.left}px`);
    el.style.setProperty("--my", `${e.clientY - r.top}px`);
    el.dataset.active = "true";
  }, []);

  const onLeave = useCallback(() => {
    if (ref.current) ref.current.dataset.active = "false";
  }, []);

  return (
    <div
      ref={ref}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      data-variant={variant}
      className={cn("spotlight relative min-w-0", className)}
    >
      {children}
    </div>
  );
}
