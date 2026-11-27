import { NextResponse, type NextRequest } from "next/server";

import { searchQuery } from "@/features/search/params";
import { searchDocs } from "@/features/search/search.repo";
import { getViewer } from "@/lib/auth/session";
import { toFailure } from "@/lib/errors/action-result";
import { enforceRateLimit } from "@/lib/security/rate-limit";

export async function GET(req: NextRequest) {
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
    const failure = toFailure("search", e);
    return NextResponse.json(failure, {
      status: failure.ok ? 200 : failure.error.code === "validation" ? 400 : 500,
    });
  }
}
