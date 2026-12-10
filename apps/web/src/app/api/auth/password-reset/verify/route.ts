import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { verifyPasswordResetCode } from "@/features/auth/password-reset";
import { errorResponse } from "@/lib/api/error-response";
import { APP_CHECK_HEADER, verifyAppCheck } from "@/lib/security/app-check";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { enforceIpBlocklist } from "@/lib/security/ip-blocklist";

const body = z
  .object({
    email: z.string().trim().email("Enter a valid email address").max(254),
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/, "Enter the 6-digit code from your email"),
  })
  .strict();

export async function POST(req: NextRequest) {
  const blocked = await enforceIpBlocklist(req);
  if (blocked) return blocked;
  const limited = await enforceRateLimit(req, "auth");
  if (limited) return limited;
  try {
    const parsed = body.parse(await req.json());
    // Per-email cap on guesses, on top of the per-IP limit and the 5-attempt code lockout.
    const limitedEmail = await enforceRateLimit(
      req,
      "otpVerifyEmail",
      `otpv:${parsed.email.toLowerCase()}`,
    );
    if (limitedEmail) return limitedEmail;
    await verifyAppCheck(req.headers.get(APP_CHECK_HEADER), "auth.password-reset.verify");
    await verifyPasswordResetCode(parsed.email, parsed.code);
    return NextResponse.json(
      { ok: true, data: null },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (e) {
    return errorResponse("auth.password-reset.verify", e);
  }
}
