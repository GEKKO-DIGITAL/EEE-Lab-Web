import { describe, expect, it } from "vitest";

import { checkBotHeaders, extractClientIp, isCloudflareIp, isEnvBlockedIp } from "./bot-guard";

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
  it("uses cf-connecting-ip when the request really came through Cloudflare", () => {
    const h = new Headers({ "x-real-ip": "172.70.1.2", "cf-connecting-ip": "203.0.113.9" });
    expect(extractClientIp(h)).toBe("203.0.113.9");
    const v6 = new Headers({ "x-real-ip": "2606:4700:10::1", "cf-connecting-ip": "198.51.100.7" });
    expect(extractClientIp(v6)).toBe("198.51.100.7");
  });

  it("ignores a spoofed cf-connecting-ip on direct (non-Cloudflare) requests", () => {
    const h = new Headers({ "x-real-ip": "203.0.113.50", "cf-connecting-ip": "1.1.1.1" });
    expect(extractClientIp(h)).toBe("203.0.113.50");
  });

  it("falls back to the first x-forwarded-for hop and normalises IPv4-mapped IPv6", () => {
    expect(
      extractClientIp(new Headers({ "x-forwarded-for": "::ffff:198.51.100.4, 10.0.0.1" })),
    ).toBe("198.51.100.4");
    expect(extractClientIp(new Headers())).toBe("anonymous");
  });
});

describe("isCloudflareIp", () => {
  it("matches published IPv4 and IPv6 ranges only", () => {
    expect(isCloudflareIp("104.16.0.1")).toBe(true);
    expect(isCloudflareIp("172.71.255.255")).toBe(true);
    expect(isCloudflareIp("172.80.0.1")).toBe(false);
    expect(isCloudflareIp("2a06:98c7::1")).toBe(true);
    expect(isCloudflareIp("2a06:98d0::1")).toBe(false);
    expect(isCloudflareIp("not-an-ip")).toBe(false);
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
