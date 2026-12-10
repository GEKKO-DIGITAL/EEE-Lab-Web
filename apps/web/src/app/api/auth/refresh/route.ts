import { NextResponse, type NextRequest } from "next/server";

import { refreshSession } from "@/features/auth/service";
import { getRequestOrigin } from "@/lib/http/origin";
import { safeNext } from "@/lib/http/safe-next";
import { enforceIpBlocklist } from "@/lib/security/ip-blocklist";

/** Re-issues the session cookie with fresh claims, then bounces back. */
export async function GET(req: NextRequest) {
  const blocked = await enforceIpBlocklist(req);
  if (blocked) return blocked;
  const origin = getRequestOrigin(req);
  const next = safeNext(req.nextUrl.searchParams.get("next"), origin);
  const result = await refreshSession();
  const target = result.ok ? next : (result.redirectTo ?? "/sign-in");
  return NextResponse.redirect(new URL(target, origin));
}
