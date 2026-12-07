import "server-only";

import { env, isDemoAuth } from "@/env";
import { AppError } from "@/lib/errors/app-error";

export const APP_CHECK_HEADER = "x-firebase-appcheck";

/**
 * Verifies a Firebase App Check token for public, unauthenticated writes
 * (sign-in exchange, contact form). Enforcement is opt-in via
 * `APP_CHECK_ENFORCE=true`; when off, tokens are still verified if present so
 * mis-configuration shows up in logs before it is switched on.
 */
export async function verifyAppCheck(
  token: string | null | undefined,
  context: string,
): Promise<void> {
  const enforce = env.APP_CHECK_ENFORCE && !isDemoAuth;
  if (!token) {
    if (enforce)
      throw new AppError("forbidden", `App Check token missing (${context})`, {
        userMessage: "This request could not be verified. Please reload the page and try again.",
      });
    return;
  }
  try {
    const { getAppCheck } = await import("firebase-admin/app-check");
    const { adminApp } = await import("@/lib/firebase/admin");
    await getAppCheck(adminApp).verifyToken(token);
  } catch (e) {
    console.warn(`[app-check] verification failed (${context})`, (e as Error).message);
    if (enforce)
      throw new AppError("forbidden", `App Check token invalid (${context})`, {
        userMessage: "This request could not be verified. Please reload the page and try again.",
      });
  }
}
