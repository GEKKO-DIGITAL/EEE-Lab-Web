import { NextResponse, type NextRequest } from "next/server";

import { isMember } from "@eee/rbac";
import { normalizeDoi } from "@eee/schemas";

import { lookupDoiMetadata } from "@/features/papers/doi.server";
import { findPaperByNormalizedDoi } from "@/features/papers/papers.repo";
import { getViewer } from "@/lib/auth/session";
import { fail, ok } from "@/lib/errors/action-result";
import { enforceRateLimit } from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getViewer();
  if (!user) return NextResponse.json(fail("unauthenticated"), { status: 401 });
  if (!isMember(user.role)) return NextResponse.json(fail("forbidden"), { status: 403 });

  const limited = await enforceRateLimit(req, "search", `doi:${user.uid}`);
  if (limited) return limited;

  const rawDoi = req.nextUrl.searchParams.get("doi") ?? "";
  const excludeId = req.nextUrl.searchParams.get("excludeId")?.trim() || null;
  const normalized = normalizeDoi(rawDoi);
  if (!normalized) {
    return NextResponse.json(
      fail("validation", {
        title: "Invalid DOI",
        description: "Enter a DOI like 10.1016/j.solmat.2025.113001 or a https://doi.org/... link.",
      }),
      { status: 400 },
    );
  }

  const [metadata, existing] = await Promise.all([
    lookupDoiMetadata(normalized),
    findPaperByNormalizedDoi(normalized),
  ]);

  const duplicate =
    existing && existing.id !== excludeId
      ? {
          id: existing.id,
          title: existing.title,
          year: existing.year,
          status: existing.status,
        }
      : null;

  if (!metadata && !duplicate) {
    return NextResponse.json(
      fail("not-found", {
        title: "DOI not found",
        description:
          "We couldn't fetch metadata for this DOI from Crossref, OpenAlex, or doi.org. You can still enter the details manually.",
      }),
      { status: 404 },
    );
  }

  return NextResponse.json(
    ok({
      metadata,
      existingPaper: duplicate,
    }),
    { headers: { "Cache-Control": "private, max-age=30" } },
  );
}
