import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { signInWithIdToken, signOut } from "@/features/auth/service";
import { toFailure } from "@/lib/errors/action-result";
import { APP_CHECK_HEADER, verifyAppCheck } from "@/lib/security/app-check";
import { enforceRateLimit } from "@/lib/security/rate-limit";

const body = z.object({
  idToken: z.string().min(20),
  signUp: z.unknown().optional(),
  invite: z.string().min(16).max(80).optional(),
});

export async function POST(req: NextRequest) {
  const limited = await enforceRateLimit(req, "auth");
  if (limited) return limited;
  try {
    const parsed = body.parse(await req.json());
    // Sign-ups are rarer and more abusable than sign-ins: a second, tighter bucket.
    if (parsed.signUp) {
      const limitedSignUp = await enforceRateLimit(req, "signup");
      if (limitedSignUp) return limitedSignUp;
    }
    await verifyAppCheck(req.headers.get(APP_CHECK_HEADER), "auth.session");
    const { redirectTo } = await signInWithIdToken(parsed.idToken, parsed.signUp, parsed.invite);
    return NextResponse.json({ ok: true, data: { redirectTo } });
  } catch (e) {
    const failure = toFailure("auth.session", e);
    const status = failure.ok ? 200 : statusFor(failure.error.code);
    return NextResponse.json(failure, { status });
  }
}

export async function DELETE() {
  await signOut();
  return NextResponse.json({ ok: true, data: null });
}

function statusFor(code: string) {
  switch (code) {
    case "unauthenticated":
      return 401;
    case "forbidden":
    case "suspended":
    case "invite-email-mismatch":
      return 403;
    case "invite-invalid":
      return 410;
    case "validation":
      return 422;
    case "rate-limited":
      return 429;
    default:
      return 500;
  }
}
