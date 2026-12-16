import { NextResponse, type NextRequest } from "next/server";

import { isMember } from "@eee/rbac";

import { searchPortalMembers } from "@/features/people/people.repo";
import { getViewer } from "@/lib/auth/session";
import { fail, ok } from "@/lib/errors/action-result";
import { enforceRateLimit } from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getViewer();
  if (!user) return NextResponse.json(fail("unauthenticated"), { status: 401 });
  if (!isMember(user.role)) return NextResponse.json(fail("forbidden"), { status: 403 });

  const limited = await enforceRateLimit(req, "search", `people-tag:${user.uid}`);
  if (limited) return limited;

  const q = (req.nextUrl.searchParams.get("q") ?? "").slice(0, 80);
  const rawLimit = Number(req.nextUrl.searchParams.get("limit") ?? "8");
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.trunc(rawLimit), 1), 15) : 8;

  const items = await searchPortalMembers(q, limit);
  return NextResponse.json(ok({ items }), {
    headers: { "Cache-Control": "private, max-age=30" },
  });
}
