"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

import { isTrackableNavigation } from "@/lib/navigation";

/**
 * Thin trace at the very top that starts the moment an in-app link is
 * clicked and finishes when the new page has rendered. It gives instant
 * feedback while the next route streams in, so a page change never feels
 * like the old page is simply stuck.
 */
export function RouteProgress() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(false);
  const active = useRef(false);
  const trickle = useRef<ReturnType<typeof setInterval> | null>(null);
  const hide = useRef<ReturnType<typeof setTimeout> | null>(null);
  const giveUp = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finishRef = useRef<() => void>(() => {});

  useEffect(() => {
    const stopTimers = () => {
      if (trickle.current) clearInterval(trickle.current);
      if (giveUp.current) clearTimeout(giveUp.current);
      trickle.current = null;
      giveUp.current = null;
    };
    const finish = () => {
      if (!active.current) return;
      active.current = false;
      stopTimers();
      setProgress(100);
      hide.current = setTimeout(() => {
        setVisible(false);
        setProgress(0);
      }, 260);
    };
    const start = () => {
      if (active.current) return;
      active.current = true;
      if (hide.current) clearTimeout(hide.current);
      setVisible(true);
      setProgress(10);
      trickle.current = setInterval(() => {
        setProgress((p) => p + (90 - p) * 0.14);
      }, 180);
      // If nothing changes (error, same route) don't leave the bar hanging.
      giveUp.current = setTimeout(finish, 8_000);
    };

    const onClick = (e: MouseEvent) => {
      const anchor = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      const ok = isTrackableNavigation(
        e,
        {
          href: anchor.href,
          target: anchor.getAttribute("target"),
          hasDownload: anchor.hasAttribute("download"),
        },
        { origin: location.origin, pathname: location.pathname, search: location.search },
      );
      if (ok) start();
    };
    // Capture phase: runs before Next's <Link> handler calls preventDefault for client navigation.
    document.addEventListener("click", onClick, true);
    finishRef.current = finish;
    return () => {
      document.removeEventListener("click", onClick, true);
      stopTimers();
      if (hide.current) clearTimeout(hide.current);
    };
  }, []);

  // A new pathname or query means the destination has rendered.
  useEffect(() => {
    finishRef.current();
  }, [pathname, search]);

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[3px]">
      <div
        className="bg-primary h-full origin-left shadow-[0_0_10px_var(--primary)] transition-[transform,opacity] duration-200 ease-out"
        style={{ transform: `scaleX(${progress / 100})`, opacity: visible ? 1 : 0 }}
      />
    </div>
  );
}
