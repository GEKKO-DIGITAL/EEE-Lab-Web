"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Counts from 0 up to `value` once the number scrolls into view (ease-out, about 1.2s). The real
 * value is server-rendered, so it shows without JavaScript and for reduced-motion visitors.
 */
export function CountUp({ value, duration = 1200 }: { value: number; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(value);

  useEffect(() => {
    const el = ref.current;
    if (!el || value <= 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        io.disconnect();
        // Wait for the intro splash, if it is playing, so the count is actually seen.
        const delay = document.documentElement.classList.contains("intro-play") ? 3300 : 150;
        setShown(0);
        const t0 = performance.now() + delay;
        const tick = (now: number) => {
          const k = Math.min(1, Math.max(0, (now - t0) / duration));
          setShown(Math.round(value * (1 - Math.pow(1 - k, 3))));
          if (k < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [value, duration]);

  return (
    <span ref={ref} className="tabular-nums">
      {shown}
    </span>
  );
}
