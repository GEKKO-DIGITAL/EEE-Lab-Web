import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { changeOwnPassword } from "@/features/auth/change-password";
import { errorResponse } from "@/lib/api/error-response";
import { requestMeta, requireMember } from "@/lib/auth/guards";
import { strongPasswordSchema } from "@/lib/auth/password-policy";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { assertSameOrigin } from "@/lib/security/upload-guard";
import { enforceIpBlocklist } from "@/lib/security/ip-blocklist";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const body = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password").max(256),
    newPassword: strongPasswordSchema,
    confirmPassword: z.string().min(1, "Confirm your new password").max(256),
  })
  .strict()
  .refine((v) => v.newPassword === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

export async function POST(req: NextRequest) {
  const blocked = await enforceIpBlocklist(req);
  if (blocked) return blocked;
  try {
    assertSameOrigin(req);
    const user = await requireMember();
    const limited = await enforceRateLimit(req, "auth", `change-pw:${user.uid}`);
    if (limited) return limited;

    const parsed = body.parse(await req.json());
    const meta = await requestMeta();
    await changeOwnPassword(
      user,
      {
        currentPassword: parsed.currentPassword,
        newPassword: parsed.newPassword,
      },
      meta,
    );

    return NextResponse.json(
      { ok: true, data: null },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (e) {
    return errorResponse("portal.change-password", e);
  }
}
