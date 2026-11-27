import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import type { z } from "zod";

import { toFailure } from "@/lib/errors/action-result";
import { AppError } from "@/lib/errors/app-error";
import type { SessionUser } from "@eee/schemas";

import { getViewer } from "@/lib/auth/session";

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
      const raw = Object.fromEntries(req.nextUrl.searchParams.entries());
      const params = schema.parse(raw);
      const viewer = await getViewer();
      const data = await fetcher(params, viewer);
      const res = NextResponse.json({ ok: true, data });
      const cache = opts.cache ?? (viewer ? "private" : "public");
      if (cache === "public") {
        res.headers.set("cache-control", `public, s-maxage=${opts.maxAge ?? 60}, stale-while-revalidate=300`);
      } else if (cache === "private") {
        res.headers.set("cache-control", "private, no-store");
      }
      return res;
    } catch (e) {
      const failure = toFailure("list", e);
      const status = failure.ok ? 200 : AppError.is(e) ? e.status : failure.error.code === "validation" ? 400 : 500;
      return NextResponse.json(failure, { status });
    }
  };
}
