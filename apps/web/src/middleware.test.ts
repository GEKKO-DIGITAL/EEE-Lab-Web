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
      const res = await middleware(makeReq("/portal/admin/graduations", await cookieFor(role)));
      expect(res.status).toBe(403);
      expect(res.headers.get("x-middleware-rewrite")).toBe("http://localhost:3000/forbidden");
      expect(res.headers.get("content-security-policy")).toMatch(/default-src 'self'/);
    }

    for (const role of ["admin", "superadmin"] as const) {
      const res = await middleware(makeReq("/portal/admin/system", await cookieFor(role)));
      expect(res.status).toBe(403);
      expect(res.headers.get("x-middleware-rewrite")).toBe("http://localhost:3000/forbidden");
      expect(res.headers.get("content-security-policy")).toMatch(/default-src 'self'/);
    }
  });

  it("blocks switched-off sections even for admins", async () => {
    const res = await middleware(makeReq("/portal/admin/graduations", await cookieFor("admin")));
    expect(res.status).toBe(403);
  });

  it("allows admin+ on /portal/admin/people and masteradmin on /portal/admin/system with nonce CSP", async () => {
    const rAdmin = await middleware(makeReq("/portal/admin/people", await cookieFor("admin")));
    expect(rAdmin.status).toBe(200);
    expect(rAdmin.headers.get("content-security-policy")).toMatch(/nonce-/);

    const rMaster = await middleware(
      makeReq("/portal/admin/system", await cookieFor("masteradmin")),
    );
    expect(rMaster.status).toBe(200);
    expect(rMaster.headers.get("content-security-policy")).toMatch(/nonce-/);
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
});
