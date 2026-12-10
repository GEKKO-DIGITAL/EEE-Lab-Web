import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { requestPasswordReset } from "@/features/auth/password-reset";
import { errorResponse } from "@/lib/api/error-response";
import { APP_CHECK_HEADER, verifyAppCheck } from "@/lib/security/app-check";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { enforceIpBlocklist } from "@/lib/security/ip-blocklist";

const body = z
  .object({
    email: z.string().trim().email("Enter a valid email address").max(254),
  })
  .strict();

export async function POST(req: NextRequest) {
  const blocked = await enforceIpBlocklist(req);
  if (blocked) return blocked;
  const limitedIp = await enforceRateLimit(req, "auth");
  if (limitedIp) return limitedIp;
  try {
    const parsed = body.parse(await req.json());
    const emailKey = parsed.email.toLowerCase();
    const limitedEmail = await enforceRateLimit(req, "passwordReset", `email:${emailKey}`);
    if (limitedEmail) return limitedEmail;

    await verifyAppCheck(req.headers.get(APP_CHECK_HEADER), "auth.password-reset.request");
    const data = await requestPasswordReset(parsed.email);
    return NextResponse.json({ ok: true, data }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return errorResponse("auth.password-reset.request", e);
  }
}
