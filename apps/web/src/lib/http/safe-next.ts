const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f]/;

/**
 * Validate a post-auth redirect target so it can never escape `origin` — including
 * via protocol-relative (`//evil.test`), backslash (`/\evil.test`), or WHATWG URL
 * control-character stripping (`/%09/evil.test`).
 */
export function safeNext(value: string | null | undefined, origin: string): string {
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\") ||
    CONTROL_CHAR_RE.test(value)
  ) {
    return "/portal";
  }
  try {
    const baseOrigin = new URL(origin).origin;
    const resolved = new URL(value, baseOrigin);
    if (resolved.origin !== baseOrigin) return "/portal";
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return "/portal";
  }
}
