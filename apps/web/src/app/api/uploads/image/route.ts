import { randomBytes } from "node:crypto";

import { NextResponse, type NextRequest } from "next/server";

import { can, decideRoute, type Permission } from "@eee/rbac";
import {
  MEDIA_INTAKE_MAX_BYTES,
  MEDIA_LIMITS,
  mediaUploadInput,
  type MediaKind,
  type MediaUploadResult,
} from "@eee/schemas";

import { errorResponse } from "@/lib/api/error-response";
import { getCurrentUser } from "@/lib/auth/session";
import { fail } from "@/lib/errors/action-result";
import { recordUpload } from "@/lib/media/ledger";
import { processImage } from "@/lib/media/process-image";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { assertSameOrigin, readBoundedFormData } from "@/lib/security/upload-guard";
import { mediaPathOf, putObject, resolveUrl } from "@/lib/storage";
import { enforceIpBlocklist } from "@/lib/security/ip-blocklist";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const KIND_PERMISSION: Record<MediaKind, Permission> = {
  "event-cover": "events:create",
  "event-photo": "events:create",
  "news-cover": "news:draft",
  "project-cover": "projects:submit",
  "research-cover": "research:manage",
  "gallery-photo": "gallery:manage",
  "person-photo": "profile:edit-own",
};

/**
 * Accepts an original image up to MEDIA_INTAKE_MAX_BYTES, compresses it on the
 * server to <= 2 MiB WebP, stores it uncommitted, and returns an opaque 128-bit mediaId.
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

    // Validate query strictly so unknown params cannot slip through.
    const rawParams = Object.fromEntries(req.nextUrl.searchParams.entries());
    const { kind } = mediaUploadInput.parse(rawParams);
    if (!can(user.role, KIND_PERMISSION[kind])) {
      return NextResponse.json(fail("forbidden"), { status: 403 });
    }

    // Gallery and event multi-photo uploads use the higher 60/10m burst; single covers use 20/10m.
    const bucket = kind === "gallery-photo" || kind === "event-photo" ? "media" : "upload";
    const limited = await enforceRateLimit(req, bucket, `${bucket}:${user.uid}`);
    if (limited) return limited;

    // Stream-bounded multipart parsing blocks chunked OOM payloads that omit Content-Length.
    const form = await readBoundedFormData(req, MEDIA_INTAKE_MAX_BYTES + 64 * 1024);
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(fail("validation", { file: "Choose an image to upload." }), {
        status: 422,
      });
    }
    if (file.size > MEDIA_INTAKE_MAX_BYTES) {
      return NextResponse.json(fail("too-large"), { status: 413 });
    }

    const rawBytes = new Uint8Array(await file.arrayBuffer());
    if (rawBytes.length > MEDIA_INTAKE_MAX_BYTES) {
      return NextResponse.json(fail("too-large"), { status: 413 });
    }

    const processed = await processImage(rawBytes, MEDIA_LIMITS[kind]);
    // 128-bit unguessable token (22 base64url chars) prevents guessing uncommitted uploads.
    const mediaId = randomBytes(16).toString("base64url");
    const path = mediaPathOf(kind, mediaId);
    await putObject(path, processed.bytes, processed.contentType, {
      uploadedBy: user.uid,
      kind,
      committed: "false",
      width: String(processed.width),
      height: String(processed.height),
    });
    await recordUpload(path, kind, user.uid);

    // Short-lived, uncached signed URL for temporary preview in Firestore mode.
    const previewUrl =
      (await resolveUrl(path, { private: true })) ?? `/api/media/${kind}/${mediaId}`;
    const data: MediaUploadResult = {
      mediaId,
      previewUrl,
      width: processed.width,
      height: processed.height,
      bytes: processed.bytes.length,
    };
    return NextResponse.json({ ok: true, data });
  } catch (e) {
    return errorResponse("media.upload", e);
  }
}
