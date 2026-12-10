/** Blocks the dismiss-click from hitting a row/link under a closing overlay. */
let blockUntil = 0;

export function blockClickThrough(ms = 400) {
  blockUntil = Math.max(blockUntil, Date.now() + ms);
}

export function isClickThroughBlocked(): boolean {
  return Date.now() < blockUntil;
}
