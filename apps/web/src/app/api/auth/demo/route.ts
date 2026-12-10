import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { isDemoAuth } from "@/env";
import { demoSignIn } from "@/features/auth/service";
import { toFailure } from "@/lib/errors/action-result";
import { enforceIpBlocklist } from "@/lib/security/ip-blocklist";

/** Development-only role picker. Returns 404 in production. */
export async function POST(req: NextRequest) {
  const blocked = await enforceIpBlocklist(req);
  if (blocked) return blocked;
  if (!isDemoAuth) return new NextResponse(null, { status: 404 });
  try {
    const { role } = z.object({ role: z.string() }).parse(await req.json());
    const { redirectTo } = await demoSignIn(role);
    return NextResponse.json({ ok: true, data: { redirectTo } });
  } catch (e) {
    return NextResponse.json(toFailure("auth.demo", e), { status: 400 });
  }
}
