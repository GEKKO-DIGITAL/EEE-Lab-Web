import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { can } from "@eee/rbac";

import { getUserByUid } from "@/features/auth/users.repo";
import { getCurrentUser } from "@/lib/auth/session";
import { fail } from "@/lib/errors/action-result";
import { readProof } from "@/lib/storage";
import { enforceIpBlocklist } from "@/lib/security/ip-blocklist";

export const dynamic = "force-dynamic";

const query = z.object({ uid: z.string().min(1).max(128) });

/** Streams one applicant's proof to a reviewer. Private, never cached, served as inert content. */
export async function GET(req: NextRequest) {
  const blocked = await enforceIpBlocklist(req);
  if (blocked) return blocked;
  const reviewer = await getCurrentUser();
  if (!reviewer) return NextResponse.json(fail("unauthenticated"), { status: 401 });
  if (reviewer.status !== "active" || !can(reviewer.role, "registrations:review"))
    return NextResponse.json(fail("forbidden"), { status: 403 });

  const parsed = query.safeParse(Object.fromEntries(req.nextUrl.searchParams.entries()));
  if (!parsed.success) return NextResponse.json(fail("validation"), { status: 400 });

  const user = await getUserByUid(parsed.data.uid);
  // Only pending requests have a proof; decided ones are wiped.
  if (!user?.proof || user.status !== "pending")
    return NextResponse.json(fail("not-found"), { status: 404 });
  const file = await readProof(user.proof.path);
  if (!file) return NextResponse.json(fail("not-found"), { status: 404 });

  const isPdf = user.proof.contentType === "application/pdf";
  const safeName = user.proof.name.replace(/[^\w. -]/g, "_");
  return new Response(Buffer.from(file.bytes), {
    headers: {
      "content-type": user.proof.contentType,
      "content-disposition": `${isPdf ? "attachment" : "inline"}; filename="${safeName}"`,
      "x-content-type-options": "nosniff",
      "cache-control": "private, no-store",
      "referrer-policy": "no-referrer",
      "content-security-policy": "default-src 'none'; sandbox",
    },
  });
}
