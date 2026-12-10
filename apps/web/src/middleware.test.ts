// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeAll, describe, expect, it } from "vitest";

import type { Role } from "@eee/rbac";

import { signSession } from "@/lib/auth/token";

const TEST_SECRET = "test-secret-for-middleware-verification-at-least-48-bytes-long";
const COOKIE_NAME = "eee_session";

let middleware: (req: NextRequest) => Promise<Response>;

async function cookieFor(role: Role, status: "active" | "pending" | "suspended" = "active") {
  const token = await signSession(
    {
      uid: `u-${role}`,
      email: `${role}@example.com`,
      name: role,
      picture: null,
      role,
      status,
      personId: null,
      sv: 0,
      rv: Math.floor(Date.now() / 1000),
    },
    TEST_SECRET,
    3600,
  );
  return `${COOKIE_NAME}=${token}`;
}

function makeReq(path: string, cookie?: string) {
  const headers = new Headers();
  if (cookie) headers.set("cookie", cookie);
  return new NextRequest(`http://localhost:3000${path}`, { headers });
}

describe("middleware security & RBAC enforcement", () => {
  beforeAll(async () => {
    process.env.SESSION_SECRET = TEST_SECRET;
    process.env.SESSION_COOKIE_NAME = COOKIE_NAME;
    const mod = await import("./middleware");
    middleware = mod.middleware;
  });

  it("redirects anonymous requests on protected routes to /sign-in with next param", async () => {
    const res = await middleware(makeReq("/portal/admin/graduations"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "http://localhost:3000/sign-in?next=%2Fportal%2Fadmin%2Fgraduations",
    );
  });

  it("rejects tampered JWT cookies and clears the stale session cookie", async () => {
    const res = await middleware(makeReq("/portal", `${COOKIE_NAME}=forged.jwt.token`));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toMatch(/\/sign-in/);
    expect(res.headers.get("set-cookie") ?? "").toMatch(/eee_session=;/);
  });

  it("blocks suspended session claims and clears their cookie", async () => {
    const cookie = await cookieFor("admin", "suspended");
    const res = await middleware(makeReq("/portal/admin/graduations", cookie));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toMatch(/\/sign-in/);
    expect(res.headers.get("set-cookie") ?? "").toMatch(/eee_session=;/);
  });

  it("redirects pending accounts away from member & admin routes to /portal/pending", async () => {
    const cookie = await cookieFor("pending", "pending");
    const res = await middleware(makeReq("/portal/admin/graduations", cookie));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/portal/pending");
  });

  it("rewrites forbidden HTML routes to /forbidden with 403 and strict CSP header", async () => {
    for (const role of ["student", "alumni", "teacher"] as const) {
      const res = await middleware(makeReq("/portal/admin/people", await cookieFor(role)));
      expect(res.status).toBe(403);
      expect(res.headers.get("x-middleware-rewrite")).toBe("http://localhost:3000/forbidden");
      expect(res.headers.get("content-security-policy")).toMatch(/default-src 'self'/);
    }
  });

  it("blocks switched-off member sections even for admins", async () => {
    const res = await middleware(makeReq("/portal/events", await cookieFor("admin")));
    expect(res.status).toBe(403);
  });

  it("allows admin on people, accounts, settings and system with nonce CSP", async () => {
    const rAdmin = await middleware(makeReq("/portal/admin/people", await cookieFor("admin")));
    expect(rAdmin.status).toBe(200);
    const csp = rAdmin.headers.get("content-security-policy") ?? "";
    expect(csp).toMatch(/nonce-/);
    // Non-production CSP must not upgrade http://localhost refresh redirects to https.
    expect(csp).not.toMatch(/upgrade-insecure-requests/);

    const rAccounts = await middleware(makeReq("/portal/admin/accounts", await cookieFor("admin")));
    expect(rAccounts.status).toBe(200);

    const rSettings = await middleware(makeReq("/portal/admin/settings", await cookieFor("admin")));
    expect(rSettings.status).toBe(200);

    const rSystem = await middleware(makeReq("/portal/admin/system", await cookieFor("admin")));
    expect(rSystem.status).toBe(200);
    expect(rSystem.headers.get("content-security-policy")).toMatch(/nonce-/);
  });

  it("uses cache-compatible static CSP on public content pages and strict nonce CSP on auth pages", async () => {
    for (const path of ["/", "/leadership", "/papers", "/news"]) {
      const res = await middleware(makeReq(path));
      expect(res.status, path).toBe(200);
      const csp = res.headers.get("content-security-policy") ?? "";
      expect(csp, path).toMatch(/default-src 'self'/);
      expect(csp, path).not.toMatch(/nonce-/);
    }

    const rSignIn = await middleware(makeReq("/sign-in"));
    expect(rSignIn.status).toBe(200);
    expect(rSignIn.headers.get("content-security-policy") ?? "").toMatch(/nonce-/);
  });

  it("returns structured JSON 401/403 envelopes on protected /api/* routes (never HTML)", async () => {
    const rAnon = await middleware(makeReq("/api/admin/registrations"));
    expect(rAnon.status).toBe(401);
    expect(await rAnon.json()).toMatchObject({ ok: false, error: { code: "unauthenticated" } });

    const rStudent = await middleware(
      makeReq("/api/admin/registrations", await cookieFor("student")),
    );
    expect(rStudent.status).toBe(403);
    expect(await rStudent.json()).toMatchObject({ ok: false, error: { code: "forbidden" } });
  });

  it("only skips signed-in redirect for /sign-in?reason=session, never arbitrary ?reason= values", async () => {
    const cookie = await cookieFor("student");
    const rNormal = await middleware(makeReq("/sign-in", cookie));
    expect(rNormal.status).toBe(307);
    expect(rNormal.headers.get("location")).toBe("http://localhost:3000/portal");

    const rArbitrary = await middleware(makeReq("/sign-in?reason=other", cookie));
    expect(rArbitrary.status).toBe(307);
    expect(rArbitrary.headers.get("location")).toBe("http://localhost:3000/portal");

    const rSignUpReason = await middleware(makeReq("/sign-up?reason=session", cookie));
    expect(rSignUpReason.status).toBe(307);
    expect(rSignUpReason.headers.get("location")).toBe("http://localhost:3000/portal");

    const rSessionExpired = await middleware(makeReq("/sign-in?reason=session", cookie));
    expect(rSessionExpired.status).toBe(200);
  });

  it("redirects stale GET page navigations to /api/auth/refresh but never redirects Server Action POSTs or RSC refreshes", async () => {
    const staleToken = await signSession(
      {
        uid: "u-student",
        email: "student@example.com",
        name: "student",
        picture: null,
        role: "student",
        status: "active",
        personId: null,
        sv: 0,
        rv: Math.floor(Date.now() / 1000) - 20 * 60, // 20 min ago (> 15 min revalidation window)
      },
      TEST_SECRET,
      3600,
    );
    const staleCookie = `${COOKIE_NAME}=${staleToken}`;

    // Normal browser GET navigation still refreshes claims.
    const pageNav = await middleware(makeReq("/portal/profile", staleCookie));
    expect(pageNav.status).toBe(307);
    expect(pageNav.headers.get("location")).toBe(
      "http://localhost:3000/api/auth/refresh?next=%2Fportal%2Fprofile",
    );

    // Server Action POST must NOT be 307-redirected to GET-only /api/auth/refresh (causes 405 / error.tsx crash).
    const actionHeaders = new Headers({
      cookie: staleCookie,
      "next-action": "abc123actionid",
    });
    const actionReq = new NextRequest("http://localhost:3000/portal/profile", {
      method: "POST",
      headers: actionHeaders,
    });
    const actionRes = await middleware(actionReq);
    expect(actionRes.status).toBe(200);

    // RSC router.refresh() GET must NOT be 307-redirected to /api/auth/refresh mid-save.
    const rscHeaders = new Headers({
      cookie: staleCookie,
      rsc: "1",
    });
    const rscReq = new NextRequest("http://localhost:3000/portal/profile", {
      method: "GET",
      headers: rscHeaders,
    });
    const rscRes = await middleware(rscReq);
    expect(rscRes.status).toBe(200);
  });

  it("never leaks 0.0.0.0 or trusts spoofed/malformed host headers in redirects", async () => {
    const prevSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
    try {
      process.env.NEXT_PUBLIC_SITE_URL = "https://mrsl.example.com";

      const withHost = new NextRequest("http://0.0.0.0:3000/portal/admin", {
        headers: { host: "localhost:3000" },
      });
      const resHost = await middleware(withHost);
      expect(resHost.status).toBe(307);
      expect(resHost.headers.get("location")).toBe(
        "http://localhost:3000/sign-in?next=%2Fportal%2Fadmin",
      );

      const withAllowedForwarded = new NextRequest("http://0.0.0.0:3000/portal", {
        headers: {
          "x-forwarded-host": "mrsl.example.com",
          "x-forwarded-proto": "https",
        },
      });
      const resForwarded = await middleware(withAllowedForwarded);
      expect(resForwarded.status).toBe(307);
      expect(resForwarded.headers.get("location")).toBe(
        "https://mrsl.example.com/sign-in?next=%2Fportal",
      );

      // Untrusted X-Forwarded-Host must NOT cause an open redirect.
      const withSpoofed = new NextRequest("http://0.0.0.0:3000/portal", {
        headers: {
          "x-forwarded-host": "evil.example.net",
          "x-forwarded-proto": "https",
        },
      });
      const resSpoofed = await middleware(withSpoofed);
      expect(resSpoofed.status).toBe(307);
      expect(resSpoofed.headers.get("location")).toBe(
        "https://mrsl.example.com/sign-in?next=%2Fportal",
      );

      // Malformed Host header must NOT throw TypeError: Invalid URL.
      const withMalformed = new NextRequest("http://0.0.0.0:3000/portal", {
        headers: { host: "bad host/evil@site" },
      });
      const resMalformed = await middleware(withMalformed);
      expect(resMalformed.status).toBe(307);
      expect(resMalformed.headers.get("location")).toBe(
        "https://mrsl.example.com/sign-in?next=%2Fportal",
      );

      delete process.env.NEXT_PUBLIC_SITE_URL;
      const bareWildcard = new NextRequest("http://0.0.0.0:3000/portal");
      const resBare = await middleware(bareWildcard);
      expect(resBare.status).toBe(307);
      expect(resBare.headers.get("location")).toBe("http://localhost:3000/sign-in?next=%2Fportal");
    } finally {
      if (prevSiteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
      else process.env.NEXT_PUBLIC_SITE_URL = prevSiteUrl;
    }
  });
});
