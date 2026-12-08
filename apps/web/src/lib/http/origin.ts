import type { NextRequest } from "next/server";

const SAFE_HOST_RE = /^[a-z0-9.-]+(?::\d{1,5})?$/i;

/**
 * Resolve a safe public origin for server-side redirects without leaking a wildcard
 * bind address (`0.0.0.0`) or trusting arbitrary client-supplied `Host` /
 * `X-Forwarded-Host` headers (preventing open redirects and URL parse crashes).
 */
export function getRequestOrigin(req: NextRequest): string {
  const configured = parseConfiguredOrigin();
  const allowedHosts = new Set<string>();
  if (configured) allowedHosts.add(configured.host.toLowerCase());

  const reqHost = req.nextUrl.host.toLowerCase();
  if (reqHost && !isWildcardHost(reqHost) && SAFE_HOST_RE.test(reqHost)) {
    allowedHosts.add(reqHost);
  }

  const forwardedHost = firstHeaderValue(req.headers.get("x-forwarded-host"));
  const headerHost = forwardedHost || firstHeaderValue(req.headers.get("host"));
  const forwardedProto = firstHeaderValue(req.headers.get("x-forwarded-proto")).toLowerCase();
  const proto =
    forwardedProto === "http" || forwardedProto === "https"
      ? forwardedProto
      : req.nextUrl.protocol.replace(":", "") || "http";

  if (headerHost && SAFE_HOST_RE.test(headerHost) && !isWildcardHost(headerHost)) {
    const normalized = headerHost.toLowerCase();
    if (allowedHosts.has(normalized) || isLoopbackHost(normalized)) {
      return `${proto}://${headerHost}`;
    }
  }

  if (configured) return configured.origin;

  const fallback = req.nextUrl.origin.replace("://0.0.0.0", "://localhost");
  return fallback;
}

function parseConfiguredOrigin(): URL | null {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    if (isWildcardHost(u.host)) return null;
    return u;
  } catch {
    return null;
  }
}

function firstHeaderValue(value: string | null): string {
  if (!value) return "";
  return value.split(",")[0]?.trim() ?? "";
}

function isWildcardHost(host: string): boolean {
  return host === "0.0.0.0" || host.startsWith("0.0.0.0:");
}

function isLoopbackHost(host: string): boolean {
  const name = host.split(":")[0] ?? "";
  return name === "localhost" || name === "127.0.0.1";
}
