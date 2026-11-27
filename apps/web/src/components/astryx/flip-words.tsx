"use client";

import { AnimatePresence, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useState } from "react";

/**
 * Cycles through a short list of words with a blur-and-slide swap. The first word is what the server
 * renders (and what reduced-motion users see), so the sentence is always complete without JS.
 */
export function FlipWords({
  words,
  interval = 2600,
  className,
}: {
  words: readonly string[];
  interval?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);

  useEffect(() => {
    if (reduce || words.length < 2) return;
    const id = setInterval(() => setI((n) => (n + 1) % words.length), interval);
    return () => clearInterval(id);
  }, [reduce, words.length, interval]);

  const word = words[i] ?? words[0] ?? "";
  return (
    <span className="relative inline-grid align-baseline">
      {/* Invisible sizer: keeps the line width stable so nothing below jumps. */}
      <span aria-hidden="true" className="invisible col-start-1 row-start-1 whitespace-nowrap">
        {[...words].sort((a, b) => b.length - a.length)[0]}
      </span>
      <AnimatePresence mode="wait" initial={false}>
        <m.span
          key={word}
          className={`col-start-1 row-start-1 whitespace-nowrap ${className ?? ""}`}
          initial={{ opacity: 0, y: 10, filter: "blur(6px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={{ opacity: 0, y: -10, filter: "blur(6px)" }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        >
          {word}
        </m.span>
      </AnimatePresence>
    </span>
  );
}
