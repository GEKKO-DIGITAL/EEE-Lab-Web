import { describe, expect, it } from "vitest";

import { AppError } from "@/lib/errors/app-error";

import { assertRateLimit, clientIp, enforceRateLimit } from "./rate-limit";

// No Upstash credentials in tests → the in-memory sliding window is exercised.
describe("rate limiting (memory fallback)", () => {
  it("allows the configured burst then answers 429 with Retry-After", async () => {
    const req = new Request("http://localhost/api/x", {
      headers: { "x-forwarded-for": "203.0.113.9, 10.0.0.1" },
    });
    expect(clientIp(req)).toBe("203.0.113.9");
    const key = `contact-test-${Date.now()}`;
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await enforceRateLimit(req, "contact", key));
    expect(results.slice(0, 3).every((r) => r === null)).toBe(true);
    const limited = results[3]!;
    expect(limited?.status).toBe(429);
    expect(Number(limited?.headers.get("Retry-After"))).toBeGreaterThan(0);
    const body = (await limited!.json()) as {
      ok: boolean;
      error: { code: string; description: string };
    };
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe("rate-limited");
    expect(body.error.description).not.toMatch(/redis|upstash|stack/i);
  });

  it("throws a typed AppError for server actions", async () => {
    const key = `signup-test-${Date.now()}`;
    for (let i = 0; i < 5; i++) await assertRateLimit("signup", key);
    await expect(assertRateLimit("signup", key)).rejects.toSatisfy(
      (e: unknown) => AppError.is(e) && e.code === "rate-limited",
    );
  });

  it("keys are independent per bucket", async () => {
    const key = `shared-${Date.now()}`;
    for (let i = 0; i < 3; i++) await assertRateLimit("contact", key);
    await expect(assertRateLimit("contact", key)).rejects.toBeInstanceOf(AppError);
    await expect(assertRateLimit("auth", key)).resolves.toBeUndefined();
  });
});
