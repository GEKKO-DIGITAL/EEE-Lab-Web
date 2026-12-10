import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { getPaperCached } from "@/features/papers/papers.repo";
import { fail } from "@/lib/errors/action-result";
import { enforceIpBlocklist } from "@/lib/security/ip-blocklist";
import { resolveUrl } from "@/lib/storage";

export const dynamic = "force-dynamic";

const idSchema = z.string().regex(/^[\w-]{3,64}$/);

/**
 * Redirects to a fresh short-lived signed URL for a published paper's PDF, so ISR-cached
 * paper pages never embed a signed URL that has already expired.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const blocked = await enforceIpBlocklist(req);
  if (blocked) return blocked;
  const parsed = idSchema.safeParse((await ctx.params).id);
  if (!parsed.success) return NextResponse.json(fail("not-found"), { status: 404 });
  const paper = await getPaperCached(parsed.data);
  if (!paper || paper.status !== "published" || !paper.pdfPath) {
    return NextResponse.json(fail("not-found"), { status: 404 });
  }
  const url = await resolveUrl(paper.pdfPath, { private: true }).catch(() => null);
  if (!url) return NextResponse.json(fail("unavailable"), { status: 503 });
  const res = NextResponse.redirect(new URL(url, req.url), 302);
  res.headers.set("cache-control", "private, no-store");
  res.headers.set("referrer-policy", "no-referrer");
  return res;
}
