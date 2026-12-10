import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import type { z } from "zod";

import type { SessionUser } from "@eee/schemas";

import { errorResponse } from "@/lib/api/error-response";
import { getViewer } from "@/lib/auth/session";
import { fail } from "@/lib/errors/action-result";
import { enforceIpBlocklist } from "@/lib/security/ip-blocklist";

const MAX_PARAMS = 20;
const MAX_PARAM_LEN = 500;
const CONTROL_CHAR_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

/** Reject oversized, duplicated, or control-character-laden query strings before Zod runs. */
function validateRawParams(req: NextRequest): Record<string, string> | null {
  const entries = [...req.nextUrl.searchParams.entries()];
  if (entries.length > MAX_PARAMS) return null;
  const out: Record<string, string> = {};
  for (const [k, v] of entries) {
    if (k.length > 40 || v.length > MAX_PARAM_LEN) return null;
    if (CONTROL_CHAR_RE.test(k) || CONTROL_CHAR_RE.test(v)) return null;
    if (Object.prototype.hasOwnProperty.call(out, k)) return null; // parameter pollution
    out[k] = v;
  }
  return out;
}

/**
 * Factory for cursor-paginated GET routes. Parses search params with Zod,
 * hands the viewer to the fetcher, and never leaks internal errors.
 */
export function createListHandler<S extends z.ZodTypeAny, T>(
  schema: S,
  fetcher: (params: z.infer<S>, viewer: SessionUser | null) => Promise<T>,
  opts: { cache?: "public" | "private" | "none"; maxAge?: number } = {},
) {
  return async function GET(req: NextRequest) {
    try {
      const blocked = await enforceIpBlocklist(req);
      if (blocked) return blocked;
      const raw = validateRawParams(req);
      if (!raw) return NextResponse.json(fail("validation"), { status: 400 });
      const params = schema.parse(raw);
      const viewer = await getViewer();
      const data = await fetcher(params, viewer);
      const res = NextResponse.json({ ok: true, data });
      const cache = opts.cache ?? (viewer ? "private" : "public");
      if (cache === "public") {
        res.headers.set(
          "cache-control",
          `public, s-maxage=${opts.maxAge ?? 300}, stale-while-revalidate=600`,
        );
      } else {
        res.headers.set("cache-control", "private, no-store");
      }
      return res;
    } catch (e) {
      return errorResponse("list", e, { validationStatus: 400 });
    }
  };
}
