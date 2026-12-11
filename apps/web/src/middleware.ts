import { NextResponse, type NextRequest } from "next/server";

import { decideRoute, homeFor } from "@eee/rbac";

import { needsRevalidation, verifySession } from "@/lib/auth/token";
import { fail } from "@/lib/errors/result";
import { getRequestOrigin } from "@/lib/http/origin";
import { checkBotHeaders, extractClientIp, isEnvBlockedIp } from "@/lib/security/bot-guard";

const COOKIE = process.env.SESSION_COOKIE_NAME ?? "eee_session";
const SIGNED_IN_HINT_COOKIE = "eee_signed_in";
const SECRET = process.env.SESSION_SECRET ?? "";
const IS_DEV = process.env.NODE_ENV !== "production";
const IS_E2E = process.env.E2E_DEMO_AUTH === "1" || process.env.E2E_RELAX_RATE_LIMITS === "1";
const SAFE_METHODS = new Set(["GET", "HEAD"]);

function denied(pathname: string, status: 403 | 404 = 403) {
  const headers = { "cache-control": "no-store" };
  return pathname.startsWith("/api/")
    ? NextResponse.json(fail(status === 404 ? "not-found" : "forbidden"), { status, headers })
    : new NextResponse(status === 404 ? "Not found" : "Forbidden", { status, headers });
}

/**
 * Same-origin CORS policy for `/api/*`: no `Access-Control-Allow-Origin` is ever sent, so
 * browsers can't read responses cross-origin, and cross-origin preflights / state-changing
 * requests are refused outright. Returns a response to short-circuit, or null to continue.
 */
function enforceCors(req: NextRequest, pathname: string, origin: string): NextResponse | null {
  if (!pathname.startsWith("/api/")) return null;
  const reqOrigin = req.headers.get("origin");
  const crossOrigin = !!reqOrigin && reqOrigin !== origin;
  if (req.method === "OPTIONS") {
    return crossOrigin
      ? denied(pathname)
      : new NextResponse(null, { status: 204, headers: { allow: "GET, HEAD, POST, DELETE" } });
  }
  if (crossOrigin && !SAFE_METHODS.has(req.method)) return denied(pathname);
  return null;
}

const AUTH_PAGE_PREFIXES = [
  "/sign-in",
  "/sign-up",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/invite",
];

function isAuthPage(pathname: string): boolean {
  return AUTH_PAGE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * 1. Blocks env-listed IPs, scanner/scripted-bot user agents and cross-origin API calls.
 * 2. Builds a per-request CSP nonce and header.
 * 3. Enforces route policy from `@eee/rbac` using the session JWT (no DB).
 * 4. Forces a claims refresh every 15 minutes so role changes propagate.
 */
export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const origin = getRequestOrigin(req);

  // 1. Network & client hygiene: static IP blocklist, scanner / scripted-bot user agents, CORS.
  if (isEnvBlockedIp(extractClientIp(req.headers))) return denied(pathname);
  const bot = checkBotHeaders({
    pathname,
    userAgent: req.headers.get("user-agent"),
    isProduction: !IS_DEV,
    isDemoOrE2e: IS_E2E,
  });
  if (bot.blocked) return denied(pathname);
  const cors = enforceCors(req, pathname, origin);
  if (cors) return cors;

  const token = req.cookies.get(COOKIE)?.value;
  const claims = token && SECRET ? await verifySession(token, SECRET) : null;
  const role = claims && claims.status !== "suspended" ? claims.role : null;

  // Signed-in users skip the auth pages unless arriving from an explicit session-expiry redirect.
  const isSessionReset =
    pathname === "/sign-in" && req.nextUrl.searchParams.get("reason") === "session";
  if (claims && role && !isSessionReset && (pathname === "/sign-in" || pathname === "/sign-up")) {
    return NextResponse.redirect(new URL(homeFor(role), origin));
  }

  const decision = decideRoute(pathname, role);
  // Strict per-request nonce CSP on authenticated, portal, and auth routes.
  // Public content pages use a cache-compatible static CSP so Vercel CDN can serve ISR HTML
  // without invoking a serverless function on every visitor hit.
  const useNonceCsp = decision !== "public" || isAuthPage(pathname);
  const nonce = useNonceCsp ? btoa(crypto.randomUUID()) : null;
  const csp = buildCsp(nonce);
  const requestHeaders = new Headers(req.headers);
  if (nonce) {
    requestHeaders.set("x-nonce", nonce);
    requestHeaders.set("content-security-policy", csp);
    // Lets server layouts branch on the route (e.g. the auth layout lets signed-in users
    // reach /forgot-password to set a password).
    requestHeaders.set("x-pathname", pathname);
  }

  if (decision === "disabled") {
    if (pathname.startsWith("/api/")) return NextResponse.json(fail("not-found"), { status: 404 });
    const res = NextResponse.rewrite(new URL("/__disabled", req.url), {
      status: 404,
      request: { headers: requestHeaders },
    });
    res.headers.set("content-security-policy", csp);
    return res;
  }

  // API callers get a JSON envelope (same shape as server actions), never an HTML page.
  if (
    pathname.startsWith("/api/") &&
    (decision === "sign-in" || decision === "pending" || decision === "forbidden")
  ) {
    const code =
      decision === "sign-in"
        ? "unauthenticated"
        : decision === "pending"
          ? "pending-approval"
          : "forbidden";
    const res = NextResponse.json(fail(code), { status: code === "unauthenticated" ? 401 : 403 });
    if (decision === "sign-in" && token) {
      res.cookies.delete(COOKIE);
      res.cookies.delete(SIGNED_IN_HINT_COOKIE);
    }
    return res;
  }

  if (decision === "sign-in") {
    const url = new URL("/sign-in", origin);
    url.searchParams.set("next", pathname + search);
    const res = NextResponse.redirect(url);
    if (token) {
      res.cookies.delete(COOKIE); // stale or suspended
      res.cookies.delete(SIGNED_IN_HINT_COOKIE);
    }
    return res;
  }
  if (decision === "pending") {
    return NextResponse.redirect(new URL("/portal/pending", origin));
  }
  if (decision === "forbidden") {
    const res = NextResponse.rewrite(new URL("/forbidden", req.url), {
      status: 403,
      request: { headers: requestHeaders },
    });
    res.headers.set("content-security-policy", csp);
    return res;
  }

  // Only redirect full browser GET navigations to /api/auth/refresh.
  // Redirecting Server Action POSTs (Next-Action) or RSC refreshes (RSC: 1) causes
  // 307 -> 405 Method Not Allowed / invalid Flight payload crashes across all save forms.
  // Server Actions and RSC layouts already verify the user directly against the DB.
  const isServerAction = req.headers.has("next-action");
  const isRscFetch = req.headers.has("rsc");
  if (
    claims &&
    decision === "allow" &&
    needsRevalidation(claims) &&
    !pathname.startsWith("/api/") &&
    req.method === "GET" &&
    !isServerAction &&
    !isRscFetch
  ) {
    const url = new URL("/api/auth/refresh", origin);
    url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }

  const res = nonce
    ? NextResponse.next({ request: { headers: requestHeaders } })
    : NextResponse.next();
  // Preserve route-specific CSPs (e.g. `default-src 'none'; sandbox` on binary media/proof routes).
  if (!pathname.startsWith("/api/")) {
    res.headers.set("content-security-policy", csp);
  }
  return res;
}

function buildCsp(nonce: string | null) {
  let wsOrigin = "";
  try {
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
    if (siteUrl) {
      const u = new URL(siteUrl);
      wsOrigin = ` ${u.protocol === "https:" ? "wss:" : "ws:"}//${u.host}`;
    }
  } catch {
    wsOrigin = "";
  }
  const scriptSrc = nonce
    ? `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://apis.google.com https://www.gstatic.com https://www.google.com${IS_DEV ? " 'unsafe-eval'" : ""}`
    : `script-src 'self' 'unsafe-inline' https://apis.google.com https://www.gstatic.com https://www.google.com${IS_DEV ? " 'unsafe-eval'" : ""}`;
  const directives = [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data: https:",
    "font-src 'self' data:",
    "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.google.com wss://*.firebaseio.com" +
      wsOrigin +
      (IS_DEV ? " http://127.0.0.1:* http://localhost:* ws://localhost:*" : ""),
    "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://www.google.com https://recaptcha.google.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    // Local HTTP (dev or E2E prod build on http://localhost) must not upgrade requests to https://.
    ...(!IS_DEV && !(process.env.NEXT_PUBLIC_SITE_URL ?? "").startsWith("http://")
      ? ["upgrade-insecure-requests"]
      : []),
  ];
  return directives.join("; ");
}

export const config = {
  matcher: [
    // Everything except static assets, Next internals, Socket.IO realtime path,
    // and multipart upload streams.
    "/((?!_next/static|_next/image|api/realtime|api/uploads/image$|api/uploads/cv$|api/registration/proof$|favicon.ico|icon.svg|robots.txt|sitemap.xml|manifest.webmanifest|.*\\.(?:png|jpg|jpeg|gif|svg|webp|avif|ico|woff2?)$).*)",
  ],
};
