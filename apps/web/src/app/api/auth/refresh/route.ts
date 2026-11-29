import { NextResponse, type NextRequest } from "next/server";

import { refreshSession } from "@/features/auth/service";

/** Re-issues the session cookie with fresh claims, then bounces back. */
export async function GET(req: NextRequest) {
  const next = safeNext(req.nextUrl.searchParams.get("next"));
  const result = await refreshSession();
  const target = result.ok ? next : (result.redirectTo ?? "/sign-in");
  return NextResponse.redirect(new URL(target, req.url));
}

function safeNext(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return "/portal";
  }
  return value;
}
