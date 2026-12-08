import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { confirmPasswordReset } from "@/features/auth/password-reset";
import { errorResponse } from "@/lib/api/error-response";
import { APP_CHECK_HEADER, verifyAppCheck } from "@/lib/security/app-check";
import { enforceRateLimit } from "@/lib/security/rate-limit";

const body = z
  .object({
    password: z
      .string()
      .min(8, "Use at least 8 characters")
      .max(128, "Keep passwords under 128 characters"),
  })
  .strict();

export async function POST(req: NextRequest) {
  const limited = await enforceRateLimit(req, "auth");
  if (limited) return limited;
  try {
    const parsed = body.parse(await req.json());
    await verifyAppCheck(req.headers.get(APP_CHECK_HEADER), "auth.password-reset.confirm");
    await confirmPasswordReset(parsed.password);
    return NextResponse.json(
      { ok: true, data: null },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (e) {
    return errorResponse("auth.password-reset.confirm", e);
  }
}
