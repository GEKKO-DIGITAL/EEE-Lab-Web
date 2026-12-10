/** Blocks the dismiss-click from hitting a row/link under a closing overlay. */
let blockUntil = 0;

export function blockClickThrough(ms = 400) {
  blockUntil = Math.max(blockUntil, Date.now() + ms);
  if (typeof document === "undefined") return;
  const prev = document.body.style.pointerEvents;
  document.body.style.pointerEvents = "none";
  window.setTimeout(() => {
    if (Date.now() >= blockUntil) document.body.style.pointerEvents = prev;
  }, ms);
}

export function isClickThroughBlocked(): boolean {
  return Date.now() < blockUntil;
}
