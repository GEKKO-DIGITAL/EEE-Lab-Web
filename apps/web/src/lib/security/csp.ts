/**
 * Content-Security-Policy builder shared by middleware (per-request nonce policy for the portal,
 * API and auth pages) and next.config.ts (the static policy anonymous visitors get on public
 * pages, which middleware skips so the CDN can answer them without running any code).
 */
export function buildCsp(nonce: string | null): string {
  const isDev = process.env.NODE_ENV !== "production";
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  let wsOrigin = "";
  try {
    if (siteUrl) {
      const u = new URL(siteUrl);
      wsOrigin = ` ${u.protocol === "https:" ? "wss:" : "ws:"}//${u.host}`;
    }
  } catch {
    wsOrigin = "";
  }
  const scriptSrc = nonce
    ? `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://apis.google.com https://www.gstatic.com https://www.google.com${isDev ? " 'unsafe-eval'" : ""}`
    : `script-src 'self' 'unsafe-inline' https://apis.google.com https://www.gstatic.com https://www.google.com${isDev ? " 'unsafe-eval'" : ""}`;
  const directives = [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data: https:",
    "font-src 'self' data:",
    "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.google.com wss://*.firebaseio.com" +
      wsOrigin +
      (isDev ? " http://127.0.0.1:* http://localhost:* ws://localhost:*" : ""),
    "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://www.google.com https://recaptcha.google.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    // Local HTTP (dev or E2E prod build on http://localhost) must not upgrade requests to https://.
    ...(!isDev && !siteUrl.startsWith("http://") ? ["upgrade-insecure-requests"] : []),
  ];
  return directives.join("; ");
}
