import { NextResponse, type NextRequest } from "next/server";

import { refreshSession } from "@/features/auth/service";
import { getRequestOrigin } from "@/lib/http/origin";

/** Re-issues the session cookie with fresh claims, then bounces back. */
export async function GET(req: NextRequest) {
  const next = safeNext(req.nextUrl.searchParams.get("next"));
  const result = await refreshSession();
  const target = result.ok ? next : (result.redirectTo ?? "/sign-in");
  return NextResponse.redirect(new URL(target, getRequestOrigin(req)));
}

function safeNext(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return "/portal";
  }
  return value;
}
