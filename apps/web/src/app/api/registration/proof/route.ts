import { NextResponse, type NextRequest } from "next/server";

import { attachProof } from "@/features/registrations/proof";
import { getCurrentUser } from "@/lib/auth/session";
import { PROOF_INTAKE_MAX_BYTES } from "@/lib/domain/proof";
import { fail, toFailure } from "@/lib/errors/action-result";
import { AppError } from "@/lib/errors/app-error";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { assertSameOrigin, readBoundedFormData } from "@/lib/security/upload-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** A signed-in applicant adds (or replaces) the proof their reviewer will see. */
export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);

    const user = await getCurrentUser();
    if (!user) return NextResponse.json(fail("unauthenticated"), { status: 401 });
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
    const failure = toFailure("registration.proof", e);
    const status = AppError.is(e) ? e.status : 500;
    return NextResponse.json(failure, { status });
  }
}
