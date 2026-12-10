import { describe, expect, it } from "vitest";

import { checkBotHeaders, extractClientIp, isEnvBlockedIp } from "./bot-guard";

const CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

describe("checkBotHeaders", () => {
  const prod = { isProduction: true };

  it("blocks vulnerability scanners everywhere, even in dev", () => {
    expect(
      checkBotHeaders({ pathname: "/", userAgent: "sqlmap/1.7", isProduction: false }),
    ).toEqual({ blocked: true, reason: "scanner-ua" });
  });

  it("blocks scripted clients and blank user agents on API and portal routes in production", () => {
    expect(
      checkBotHeaders({ ...prod, pathname: "/api/people", userAgent: "curl/8.4.0" }).blocked,
    ).toBe(true);
    expect(
      checkBotHeaders({ ...prod, pathname: "/portal", userAgent: "python-requests/2.31" }).blocked,
    ).toBe(true);
    expect(checkBotHeaders({ ...prod, pathname: "/api/search", userAgent: "" }).blocked).toBe(true);
  });

  it("lets browsers, search crawlers and public pages through", () => {
    expect(checkBotHeaders({ ...prod, pathname: "/api/search", userAgent: CHROME }).blocked).toBe(
      false,
    );
    expect(
      checkBotHeaders({ ...prod, pathname: "/api/people", userAgent: "Googlebot/2.1" }).blocked,
    ).toBe(false);
    expect(checkBotHeaders({ ...prod, pathname: "/news", userAgent: "curl/8.4.0" }).blocked).toBe(
      false,
    );
  });

  it("does not block scripted clients during E2E runs", () => {
    expect(
      checkBotHeaders({ ...prod, isDemoOrE2e: true, pathname: "/api/x", userAgent: "playwright" })
        .blocked,
    ).toBe(false);
  });
});

describe("extractClientIp", () => {
  it("ignores a client-sent cf-connecting-ip (spoofing) and trusts the platform header", () => {
    const h = new Headers({ "cf-connecting-ip": "1.1.1.1", "x-real-ip": "203.0.113.9" });
    expect(extractClientIp(h)).toBe("203.0.113.9");
  });

  it("falls back to the first x-forwarded-for hop and normalises IPv4-mapped IPv6", () => {
    expect(
      extractClientIp(new Headers({ "x-forwarded-for": "::ffff:198.51.100.4, 10.0.0.1" })),
    ).toBe("198.51.100.4");
    expect(extractClientIp(new Headers())).toBe("anonymous");
  });
});

describe("isEnvBlockedIp", () => {
  it("matches comma or space separated entries", () => {
    expect(isEnvBlockedIp("203.0.113.9", "198.51.100.1, 203.0.113.9")).toBe(true);
    expect(isEnvBlockedIp("::ffff:203.0.113.9", "203.0.113.9")).toBe(true);
    expect(isEnvBlockedIp("203.0.113.10", "203.0.113.9")).toBe(false);
    expect(isEnvBlockedIp("203.0.113.9", "")).toBe(false);
  });
});
