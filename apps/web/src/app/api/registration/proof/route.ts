import { NextResponse, type NextRequest } from "next/server";

import { attachProof } from "@/features/registrations/proof";
import { errorResponse } from "@/lib/api/error-response";
import { getCurrentUser } from "@/lib/auth/session";
import { PROOF_INTAKE_MAX_BYTES } from "@/lib/domain/proof";
import { fail } from "@/lib/errors/action-result";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { assertSameOrigin, readBoundedFormData } from "@/lib/security/upload-guard";
import { enforceIpBlocklist } from "@/lib/security/ip-blocklist";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** A signed-in applicant adds (or replaces) the proof their reviewer will see. */
export async function POST(req: NextRequest) {
  const blocked = await enforceIpBlocklist(req);
  if (blocked) return blocked;
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json(fail("unauthenticated"), { status: 401 });
    assertSameOrigin(req);
    if (user.status !== "pending") return NextResponse.json(fail("forbidden"), { status: 403 });

    const limited = await enforceRateLimit(req, "upload", `proof:${user.uid}`);
    if (limited) return limited;

    const form = await readBoundedFormData(req, PROOF_INTAKE_MAX_BYTES + 64 * 1024);
    const file = form.get("file");
    if (!(file instanceof File))
      return NextResponse.json(fail("validation", { file: "Choose a file to upload." }), {
        status: 422,
      });

    const bytes = new Uint8Array(await file.arrayBuffer());
    const saved = await attachProof(user, file.name, bytes);
    return NextResponse.json({ ok: true, data: saved });
  } catch (e) {
    return errorResponse("registration.proof", e);
  }
}
