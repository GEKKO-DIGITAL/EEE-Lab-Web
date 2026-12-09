"use client";

import { useEffect } from "react";

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

/**
 * Scroll reveal for every `.reveal` element (cards, section headers): when an element first enters
 * the viewport it fades and rises into place. Elements entering together are staggered, so a grid
 * of cards comes in one after another.
 *
 * - Uses the Web Animations API only, never DOM attributes or classes on the elements, so it can't
 *   cause hydration mismatches in streamed (Suspense) sections that hydrate later.
 * - Works in every browser (IntersectionObserver). Without JavaScript everything is visible.
 * - While the intro splash plays, reveals wait; the first cards come in as it hands over.
 * - New `.reveal` elements after client-side navigation are picked up by a MutationObserver.
 * - Skipped entirely for reduced motion.
 */
export function ScrollReveal() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const root = document.documentElement;
    const holds = new Map<Element, Animation>();
    let pending: Element[] = [];
    let flushTimer = 0;
    const introPlaying = () =>
      root.classList.contains("intro-play") && !root.classList.contains("intro-docking");

    const flush = () => {
      flushTimer = 0;
      if (introPlaying()) return; // the class observer below flushes when the intro hands over
      const batch = pending.sort((a, b) => {
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        return ra.top - rb.top || ra.left - rb.left;
      });
      pending = [];
      batch.forEach((el, i) => {
        el.animate(
          [
            { opacity: 0, transform: "translateY(28px) scale(0.98)" },
            { opacity: 1, transform: "none" },
          ],
          { duration: 750, delay: Math.min(i, 8) * 70, easing: EASE, fill: "backwards" },
        );
        holds.get(el)?.cancel();
        holds.delete(el);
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

    const untrack = (el: Element) => {
      io.unobserve(el);
      holds.get(el)?.cancel();
      holds.delete(el);
    };
    const track = (el: Element) => {
      // Never hide/re-animate elements inside the portal where saves and refetches update the DOM.
      if (window.location.pathname.startsWith("/portal")) return;
      if (holds.has(el)) return;
      // Hold it invisible until it is revealed (an animation, not a style attribute).
      holds.set(
        el,
        el.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 1, fill: "forwards" }),
      );
      io.observe(el);
    };
    const watch = (scope: ParentNode) => scope.querySelectorAll(".reveal").forEach(track);
    watch(document);

    const mo = new MutationObserver((records) => {
      for (const r of records) {
        r.removedNodes.forEach((n) => {
          if (!(n instanceof Element)) return;
          if (n.matches(".reveal")) untrack(n);
          n.querySelectorAll(".reveal").forEach(untrack);
        });
        r.addedNodes.forEach((n) => {
          if (!(n instanceof Element)) return;
          if (n.matches(".reveal")) track(n);
          watch(n);
        });
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });

    const introWatch = new MutationObserver(() => {
      if (!introPlaying() && pending.length) schedule();
    });
    introWatch.observe(root, { attributes: true, attributeFilter: ["class"] });

    return () => {
      io.disconnect();
      mo.disconnect();
      introWatch.disconnect();
      window.clearTimeout(flushTimer);
      holds.forEach((a) => a.cancel());
    };
  }, []);
  return null;
}
