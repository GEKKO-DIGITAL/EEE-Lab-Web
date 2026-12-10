import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import { env } from "@/env";
import { fail } from "@/lib/errors/action-result";
import { extractClientIp } from "@/lib/security/bot-guard";

type Bucket =
  | "auth"
  | "passwordReset"
  | "otpVerifyEmail"
  | "contact"
  | "search"
  | "upload"
  | "media"
  | "signup"
  | "graduation"
  | "export"
  | "realtime"
  | "realtimeIp";

const LIMITS: Record<Bucket, { tokens: number; window: `${number} ${"s" | "m" | "h"}` }> = {
  auth: { tokens: 10, window: "1 m" },
  passwordReset: { tokens: 5, window: "10 m" },
  otpVerifyEmail: { tokens: 6, window: "15 m" },
  signup: { tokens: 5, window: "10 m" },
  contact: { tokens: 3, window: "10 m" },
  search: { tokens: 60, window: "1 m" },
  upload: { tokens: 20, window: "10 m" },
  media: { tokens: 60, window: "10 m" },
  graduation: { tokens: 5, window: "10 m" },
  export: { tokens: 10, window: "10 m" },
  realtime: { tokens: 30, window: "1 m" },
  realtimeIp: { tokens: 120, window: "1 m" },
};

type Limiter = { limit: (key: string) => Promise<{ success: boolean; reset: number }> };
const limiters = new Map<Bucket, Limiter>();

/** In-memory fallback for local dev and single-instance deployments. */
function memoryLimiter(tokens: number, windowMs: number): Limiter {
  const hits = new Map<string, number[]>();
  return {
    async limit(key) {
      const now = Date.now();
      const arr = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
      arr.push(now);
      hits.set(key, arr);
      if (hits.size > 10_000) hits.clear();
      return { success: arr.length <= tokens, reset: now + windowMs };
    },
  };
}

function windowToMs(w: string) {
  const [n, unit] = w.split(" ");
  const mult = unit === "h" ? 3_600_000 : unit === "m" ? 60_000 : 1000;
  return Number(n) * mult;
}

async function getLimiter(bucket: Bucket): Promise<Limiter> {
  const cached = limiters.get(bucket);
  if (cached) return cached;
  const cfg = LIMITS[bucket];
  let limiter: Limiter;
  if (env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN) {
    const [{ Ratelimit }, { Redis }] = await Promise.all([
      import("@upstash/ratelimit"),
      import("@upstash/redis"),
    ]);
    const rl = new Ratelimit({
      redis: new Redis({ url: env.UPSTASH_REDIS_REST_URL, token: env.UPSTASH_REDIS_REST_TOKEN }),
      limiter: Ratelimit.slidingWindow(cfg.tokens, cfg.window),
      prefix: `eee:rl:${bucket}`,
      analytics: false,
    });
    limiter = { limit: (key) => rl.limit(key) };
  } else {
    limiter = memoryLimiter(cfg.tokens, windowToMs(cfg.window));
  }
  limiters.set(bucket, limiter);
  return limiter;
}

export function clientIp(req: NextRequest | Request) {
  return extractClientIp(req.headers);
}

function relaxForE2e() {
  // Never honour the E2E escape hatch on a real (Vercel) deployment.
  return process.env.E2E_RELAX_RATE_LIMITS === "1" && !process.env.VERCEL;
}

/** Returns a 429 response when limited, otherwise null. */
export async function enforceRateLimit(
  req: NextRequest | Request,
  bucket: Bucket,
  key = clientIp(req),
) {
  if (relaxForE2e()) return null;
  const limiter = await getLimiter(bucket);
  const { success, reset } = await limiter.limit(key);
  if (success) return null;
  return NextResponse.json(fail("rate-limited"), {
    status: 429,
    headers: { "Retry-After": String(Math.max(1, Math.ceil((reset - Date.now()) / 1000))) },
  });
}

/** Same check for server actions (throws instead of returning a Response). */
export async function assertRateLimit(bucket: Bucket, key: string) {
  if (relaxForE2e()) return;
  const limiter = await getLimiter(bucket);
  const { success } = await limiter.limit(key);
  if (!success) {
    const { AppError } = await import("@/lib/errors/app-error");
    throw new AppError("rate-limited");
  }
}
