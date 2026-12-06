import { NextResponse, type NextRequest } from "next/server";

import { decideRoute, homeFor } from "@eee/rbac";

import { needsRevalidation, verifySession } from "@/lib/auth/token";
import { fail } from "@/lib/errors/action-result";

const COOKIE = process.env.SESSION_COOKIE_NAME ?? "eee_session";
const SECRET = process.env.SESSION_SECRET ?? "";
const IS_DEV = process.env.NODE_ENV !== "production";

/**
 * 1. Builds a per-request CSP nonce and header.
 * 2. Enforces route policy from `@eee/rbac` using the session JWT (no DB).
 * 3. Forces a claims refresh every 15 minutes so role changes propagate.
 */
export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;

  const nonce = btoa(crypto.randomUUID());
  const csp = buildCsp(nonce);
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("content-security-policy", csp);

  const token = req.cookies.get(COOKIE)?.value;
  const claims = token && SECRET ? await verifySession(token, SECRET) : null;
  const role = claims && claims.status !== "suspended" ? claims.role : null;

  // Signed-in users skip the auth pages unless arriving from an explicit session-expiry redirect.
  const isSessionReset =
    pathname === "/sign-in" && req.nextUrl.searchParams.get("reason") === "session";
  if (claims && role && !isSessionReset && (pathname === "/sign-in" || pathname === "/sign-up")) {
    return NextResponse.redirect(new URL(homeFor(role), req.url));
  }

  const decision = decideRoute(pathname, role);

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
    if (decision === "sign-in" && token) res.cookies.delete(COOKIE);
    return res;
  }

  if (decision === "sign-in") {
    const url = new URL("/sign-in", req.url);
    url.searchParams.set("next", pathname + search);
    const res = NextResponse.redirect(url);
    if (token) res.cookies.delete(COOKIE); // stale or suspended
    return res;
  }
  if (decision === "pending") {
    return NextResponse.redirect(new URL("/portal/pending", req.url));
  }
  if (decision === "forbidden") {
    const res = NextResponse.rewrite(new URL("/forbidden", req.url), {
      status: 403,
      request: { headers: requestHeaders },
    });
    res.headers.set("content-security-policy", csp);
    return res;
  }

  if (
    claims &&
    decision === "allow" &&
    needsRevalidation(claims) &&
    !pathname.startsWith("/api/")
  ) {
    const url = new URL("/api/auth/refresh", req.url);
    url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }

  const res = NextResponse.next({ request: { headers: requestHeaders } });
  // Preserve route-specific CSPs (e.g. `default-src 'none'; sandbox` on binary media/proof routes).
  if (!pathname.startsWith("/api/")) {
    res.headers.set("content-security-policy", csp);
  }
  return res;
}

function buildCsp(nonce: string) {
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
  // Vercel's preview toolbar (comments, feedback) loads from vercel.live. Allow it on preview
  // deployments only; production keeps the strict policy.
  const toolbar = process.env.VERCEL_ENV === "preview";
  const live = (sources: string) => (toolbar ? ` ${sources}` : "");
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://apis.google.com https://www.gstatic.com https://www.google.com${live("https://vercel.live")}${IS_DEV ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' 'unsafe-inline'${live("https://vercel.live")}`,
    "img-src 'self' blob: data: https:",
    `font-src 'self' data:${live("https://vercel.live https://assets.vercel.com")}`,
    "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.google.com https://*.cloudfunctions.net wss://*.firebaseio.com" +
      wsOrigin +
      live("https://vercel.live wss://ws-us3.pusher.com") +
      (IS_DEV ? " http://127.0.0.1:* http://localhost:* ws://localhost:*" : ""),
    `frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://www.google.com https://recaptcha.google.com${live("https://vercel.live")}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "upgrade-insecure-requests",
  ];
  return directives.join("; ");
}

export const config = {
  matcher: [
    // Everything except static assets, Next internals, Socket.IO realtime path,
    // and multipart upload streams.
    "/((?!_next/static|_next/image|api/realtime|api/uploads/image$|api/registration/proof$|favicon.ico|icon.svg|robots.txt|sitemap.xml|manifest.webmanifest|.*\\.(?:png|jpg|jpeg|gif|svg|webp|avif|ico|woff2?)$).*)",
  ],
};
