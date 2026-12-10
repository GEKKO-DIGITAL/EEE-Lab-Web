import { NextResponse, type NextRequest } from "next/server";

import { mediaIdSchema, mediaKindSchema } from "@eee/schemas";

import { env } from "@/env";
import { fail } from "@/lib/errors/action-result";
import { cvPathOf, mediaPathOf, readObject } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Streams uploaded public media (images and CV PDFs) in memory/demo mode only.
 * In Firestore mode, public media is served from the Supabase media bucket; this route 404s.
 * Registration proofs live under `registration-proofs/` and are never served here.
 */
export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ kind: string; id: string }> },
) {
  if (env.DATA_SOURCE !== "memory") {
    return NextResponse.json(fail("not-found"), { status: 404 });
  }
  const { kind: rawKind, id: rawId } = await ctx.params;
  const id = mediaIdSchema.safeParse(rawId);
  if (!id.success) {
    return NextResponse.json(fail("not-found"), { status: 404 });
  }

  let storagePath: string;
  const isCv = rawKind === "person-cv";
  if (isCv) {
    storagePath = cvPathOf(id.data);
  } else {
    const kind = mediaKindSchema.safeParse(rawKind);
    if (!kind.success) {
      return NextResponse.json(fail("not-found"), { status: 404 });
    }
    storagePath = mediaPathOf(kind.data, id.data);
  }

  const file = await readObject(storagePath);
  if (!file) {
    return NextResponse.json(fail("not-found"), { status: 404 });
  }

  const headers: Record<string, string> = {
    "content-type": file.contentType,
    "content-length": String(file.bytes.length),
    "cache-control": "public, max-age=300",
    "x-content-type-options": "nosniff",
    "content-security-policy": "default-src 'none'; sandbox",
  };
  if (isCv) {
    const rawDl = req.nextUrl.searchParams.get("download");
    if (rawDl) {
      const safeName = rawDl.replace(/[^\w.-]+/g, "").slice(0, 80) || "cv.pdf";
      headers["content-disposition"] = `attachment; filename="${safeName}"`;
    }
  }

  return new NextResponse(Buffer.from(file.bytes), {
    status: 200,
    headers,
  });
}
