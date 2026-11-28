import { NextResponse, type NextRequest } from "next/server";

import { attachProof } from "@/features/registrations/proof";
import { getCurrentUser } from "@/lib/auth/session";
import { PROOF_MAX_BYTES } from "@/lib/domain/proof";
import { fail, toFailure } from "@/lib/errors/action-result";
import { AppError } from "@/lib/errors/app-error";
import { enforceRateLimit } from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";

/** A signed-in applicant adds (or replaces) the proof their reviewer will see. */
export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json(fail("unauthenticated"), { status: 401 });
    if (user.status !== "pending") return NextResponse.json(fail("forbidden"), { status: 403 });

    const limited = await enforceRateLimit(req, "upload", `proof:${user.uid}`);
    if (limited) return limited;

    // Reject oversized bodies before reading them (multipart adds a little overhead).
    const declared = Number(req.headers.get("content-length") ?? 0);
    if (declared > PROOF_MAX_BYTES + 64 * 1024)
      return NextResponse.json(fail("too-large"), { status: 413 });

    const form = await req.formData();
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
