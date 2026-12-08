import { NextResponse, type NextRequest } from "next/server";

import { mediaIdSchema, mediaKindSchema } from "@eee/schemas";

import { env } from "@/env";
import { fail } from "@/lib/errors/action-result";
import { mediaPathOf, readObject } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Streams uploaded public media in memory/demo mode only.
 * In Firestore mode, public images are served from the Supabase media bucket; this route 404s.
 * Registration proofs live under `registration-proofs/` and are never served here.
 */
export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ kind: string; id: string }> },
) {
  if (env.DATA_SOURCE !== "memory") {
    return NextResponse.json(fail("not-found"), { status: 404 });
  }
  const { kind: rawKind, id: rawId } = await ctx.params;
  const kind = mediaKindSchema.safeParse(rawKind);
  const id = mediaIdSchema.safeParse(rawId);
  if (!kind.success || !id.success) {
    return NextResponse.json(fail("not-found"), { status: 404 });
  }

  const file = await readObject(mediaPathOf(kind.data, id.data));
  if (!file) {
    return NextResponse.json(fail("not-found"), { status: 404 });
  }

  return new NextResponse(Buffer.from(file.bytes), {
    status: 200,
    headers: {
      "content-type": file.contentType,
      "content-length": String(file.bytes.length),
      "cache-control": "public, max-age=300",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
    },
  });
}
