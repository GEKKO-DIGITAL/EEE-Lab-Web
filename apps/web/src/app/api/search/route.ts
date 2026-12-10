import { NextResponse, type NextRequest } from "next/server";

import { searchQuery } from "@/features/search/params";
import { searchDocs } from "@/features/search/search.repo";
import { errorResponse } from "@/lib/api/error-response";
import { getViewer } from "@/lib/auth/session";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { enforceIpBlocklist } from "@/lib/security/ip-blocklist";

export async function GET(req: NextRequest) {
  const blocked = await enforceIpBlocklist(req);
  if (blocked) return blocked;
  const limited = await enforceRateLimit(req, "search");
  if (limited) return limited;
  try {
    const params = searchQuery.parse(Object.fromEntries(req.nextUrl.searchParams.entries()));
    const viewer = await getViewer();
    const hits = await searchDocs({
      q: params.q,
      type: params.type ?? null,
      role: viewer?.role ?? null,
      limit: params.limit,
    });
    const res = NextResponse.json({ ok: true, data: hits });
    res.headers.set(
      "cache-control",
      viewer ? "private, no-store" : "public, s-maxage=30, stale-while-revalidate=120",
    );
    return res;
  } catch (e) {
    return errorResponse("search", e, { validationStatus: 400 });
  }
}
