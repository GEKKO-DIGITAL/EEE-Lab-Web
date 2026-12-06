"use client";

import { useEffect } from "react";

/**
 * Scroll reveal for every `.reveal` element (cards, section headers). When an element first enters
 * the viewport it gets `data-in`, and CSS plays a fade-and-rise. Elements that enter together are
 * staggered, so a grid of cards comes in one after another.
 *
 * - Works in every browser (IntersectionObserver, not CSS scroll timelines).
 * - Content is never hidden without JavaScript: the hidden state only applies once
 *   `html.reveal-on` is set here.
 * - While the intro splash plays, nothing is revealed; the first cards come in as it hands over.
 * - New `.reveal` elements after client-side navigation are picked up by a MutationObserver.
 * - Skipped entirely for reduced motion.
 */
export function ScrollReveal() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const root = document.documentElement;
    root.classList.add("reveal-on");

    let pending: Element[] = [];
    let flushTimer = 0;
    const introPlaying = () =>
      root.classList.contains("intro-play") && !root.classList.contains("intro-docking");

    const flush = () => {
      flushTimer = 0;
      if (introPlaying()) return; // the class observer below flushes when the intro hands over
      const batch = pending
        .filter((el) => !el.hasAttribute("data-in"))
        .sort((a, b) => {
          const ra = a.getBoundingClientRect();
          const rb = b.getBoundingClientRect();
          return ra.top - rb.top || ra.left - rb.left;
        });
      pending = [];
      batch.forEach((el, i) => {
        (el as HTMLElement).style.setProperty("--reveal-delay", `${Math.min(i, 8) * 70}ms`);
        el.setAttribute("data-in", "");
      });
    };
    const schedule = () => {
      if (!flushTimer) flushTimer = window.setTimeout(flush, 30);
    };

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          io.unobserve(e.target);
          pending.push(e.target);
        }
        schedule();
      },
      { rootMargin: "0px 0px -6% 0px", threshold: 0.08 },
    );

    const watch = (scope: ParentNode) => {
      scope.querySelectorAll(".reveal:not([data-in])").forEach((el) => io.observe(el));
    };
    watch(document);

    const mo = new MutationObserver((records) => {
      for (const r of records) {
        r.addedNodes.forEach((n) => {
          if (!(n instanceof Element)) return;
          if (n.matches(".reveal:not([data-in])")) io.observe(n);
          watch(n);
        });
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });

    // When the intro starts handing over (or ends), reveal whatever is already on screen.
    const introWatch = new MutationObserver(() => {
      if (!introPlaying() && pending.length) schedule();
    });
    introWatch.observe(root, { attributes: true, attributeFilter: ["class"] });

    return () => {
      io.disconnect();
      mo.disconnect();
      introWatch.disconnect();
      window.clearTimeout(flushTimer);
      root.classList.remove("reveal-on");
    };
  }, []);
  return null;
}
