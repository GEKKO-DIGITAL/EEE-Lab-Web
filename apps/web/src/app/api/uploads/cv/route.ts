import { randomBytes } from "node:crypto";

import { NextResponse, type NextRequest } from "next/server";

import { can, decideRoute } from "@eee/rbac";
import { PERSON_CV_MAX_BYTES, type CvUploadResult } from "@eee/schemas";

import { errorResponse } from "@/lib/api/error-response";
import { getCurrentUser } from "@/lib/auth/session";
import { fail } from "@/lib/errors/action-result";
import { recordUpload } from "@/lib/media/ledger";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { assertSameOrigin, readBoundedFormData } from "@/lib/security/upload-guard";
import { cvPathOf, putObject, resolveUrl } from "@/lib/storage";
import { enforceIpBlocklist } from "@/lib/security/ip-blocklist";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Check the standard `%PDF-` magic header (first 5 bytes). */
function isPdfBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 5 &&
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 && // F
    bytes[4] === 0x2d // -
  );
}

function sanitizeFileName(raw: string): string {
  const base = raw
    .replace(/[/\\]+/g, "")
    .replace(/[^\w.\- ]+/g, "")
    .trim()
    .slice(0, 100);
  if (!base) return "cv.pdf";
  return /\.pdf$/i.test(base) ? base : `${base}.pdf`;
}

/**
 * Accepts a PDF CV up to PERSON_CV_MAX_BYTES (4 MiB), verifies PDF magic bytes,
 * stores it uncommitted under `media/person-cv/<id>.pdf`, and returns an opaque 128-bit cvId.
 */
export async function POST(req: NextRequest) {
  const blocked = await enforceIpBlocklist(req);
  if (blocked) return blocked;
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json(fail("unauthenticated"), { status: 401 });
    assertSameOrigin(req);
    if (user.status === "suspended") return NextResponse.json(fail("suspended"), { status: 403 });
    const decision = decideRoute(req.nextUrl.pathname, user.role);
    if (decision === "pending" || user.status !== "active") {
      return NextResponse.json(fail("pending-approval"), { status: 403 });
    }
    if (decision !== "allow") {
      return NextResponse.json(fail("forbidden"), { status: 403 });
    }
    if (!can(user.role, "profile:edit-own") && !can(user.role, "people:edit")) {
      return NextResponse.json(fail("forbidden"), { status: 403 });
    }

    const limited = await enforceRateLimit(req, "upload", `upload:${user.uid}`);
    if (limited) return limited;

    const form = await readBoundedFormData(req, PERSON_CV_MAX_BYTES + 64 * 1024);
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(fail("validation", { file: "Choose a PDF file to upload." }), {
        status: 422,
      });
    }
    if (file.size === 0) {
      return NextResponse.json(fail("validation", { file: "The selected PDF is empty." }), {
        status: 422,
      });
    }
    if (file.size > PERSON_CV_MAX_BYTES) {
      return NextResponse.json(fail("too-large"), { status: 413 });
    }

    const rawBytes = new Uint8Array(await file.arrayBuffer());
    if (rawBytes.length > PERSON_CV_MAX_BYTES) {
      return NextResponse.json(fail("too-large"), { status: 413 });
    }
    if (!isPdfBytes(rawBytes)) {
      return NextResponse.json(
        fail("validation", { file: "Please upload a valid PDF document (.pdf)." }),
        { status: 422 },
      );
    }

    const cvId = randomBytes(16).toString("base64url");
    const fileName = sanitizeFileName(file.name);
    const path = cvPathOf(cvId);
    await putObject(path, rawBytes, "application/pdf", {
      uploadedBy: user.uid,
      kind: "person-cv",
      committed: "false",
      fileName,
    });
    await recordUpload(path, "person-cv", user.uid);

    const previewUrl =
      (await resolveUrl(path, { private: true })) ?? `/api/media/person-cv/${cvId}`;
    const data: CvUploadResult = {
      cvId,
      previewUrl,
      bytes: rawBytes.length,
      fileName,
    };
    return NextResponse.json({ ok: true, data });
  } catch (e) {
    return errorResponse("cv.upload", e);
  }
}
