import "server-only";

import type { NextRequest } from "next/server";

import { AppError } from "@/lib/errors/app-error";

/**
 * Defense-in-depth CSRF check for state-changing upload route handlers.
 * Requires a same-origin signal (`Origin`, `Referer`, or `Sec-Fetch-Site: same-origin`)
 * and rejects cross-site/same-site fetches or mismatched origins while respecting
 * `X-Forwarded-Host` / `X-Forwarded-Proto` behind reverse proxies (Nginx/Caddy/Cloud Run).
 */
export function assertSameOrigin(req: NextRequest) {
  const fetchSite = req.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin") {
    throw new AppError("forbidden", "Cross-site upload rejected");
  }

  const forwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || req.headers.get("host");
  const proto =
    req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
    req.nextUrl.protocol.replace(/:$/, "");
  const expected = host ? `${proto}://${host}` : req.nextUrl.origin;

  const isAllowedOrigin = (candidate: string) =>
    candidate === req.nextUrl.origin || candidate === expected;

  const origin = req.headers.get("origin");
  if (origin) {
    if (!isAllowedOrigin(origin)) {
      throw new AppError("forbidden", "Origin mismatch on upload");
    }
    return;
  }

  const referer = req.headers.get("referer");
  if (referer) {
    try {
      if (isAllowedOrigin(new URL(referer).origin)) return;
    } catch {
      // Invalid Referer falls through to rejection below.
    }
    throw new AppError("forbidden", "Referer mismatch on upload");
  }

  if (fetchSite === "same-origin") return;
  throw new AppError("forbidden", "Missing Origin header on upload");
}

/**
 * Read multipart form data while enforcing a hard byte ceiling on the stream.
 * Protects against `Transfer-Encoding: chunked` requests that omit `Content-Length`
 * and would otherwise buffer an unbounded payload into RAM before validation runs.
 */
export async function readBoundedFormData(
  req: NextRequest,
  maxBodyBytes: number,
): Promise<FormData> {
  const contentType = req.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("multipart/form-data")) {
    throw new AppError("validation", "Expected multipart form data", {
      fieldErrors: { file: "Send the file as multipart form data." },
    });
  }

  const declared = Number(req.headers.get("content-length") ?? 0);
  if (Number.isFinite(declared) && declared > maxBodyBytes) {
    throw new AppError("too-large");
  }

  if (!req.body) {
    throw new AppError("validation", "Missing request body", {
      fieldErrors: { file: "Choose a file to upload." },
    });
  }

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBodyBytes) {
        await reader.cancel().catch(() => undefined);
        throw new AppError("too-large");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  try {
    return await new Response(Buffer.concat(chunks), {
      headers: { "content-type": contentType },
    }).formData();
  } catch {
    throw new AppError("validation", "Malformed multipart body", {
      fieldErrors: { file: "Send the file as multipart form data." },
    });
  }
}
