import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { toViewerChip } from "@eee/schemas";

import { signInWithIdToken, signOut } from "@/features/auth/service";
import { viewerPhotoUrl } from "@/features/people/viewer-photo";
import { errorResponse } from "@/lib/api/error-response";
import { getViewer } from "@/lib/auth/session";
import { APP_CHECK_HEADER, verifyAppCheck } from "@/lib/security/app-check";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { enforceIpBlocklist } from "@/lib/security/ip-blocklist";

const body = z.object({
  idToken: z.string().min(20),
  signUp: z.unknown().optional(),
  invite: z.string().min(16).max(80).optional(),
});

/**
 * Lightweight session chip for public ISR pages. Anonymous visitors cost 0 DB reads;
 * signed-in users with a linked profile cost one, so the header shows the same
 * directory photo as the portal instead of only the account (Google) avatar.
 */
export async function GET() {
  const viewer = await getViewer();
  const photoUrl = viewer ? await viewerPhotoUrl(viewer.personId).catch(() => null) : null;
  return NextResponse.json(
    { ok: true, data: viewer ? toViewerChip(viewer, { photoUrl }) : null },
    { headers: { "cache-control": "private, no-store" } },
  );
}

export async function POST(req: NextRequest) {
  const blocked = await enforceIpBlocklist(req);
  if (blocked) return blocked;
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
    return errorResponse("auth.session", e);
  }
}

export async function DELETE() {
  await signOut();
  return NextResponse.json({ ok: true, data: null });
}
