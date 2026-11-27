"use client";

/**
 * Firebase App Check (reCAPTCHA v3) — browser side.
 *
 * Only initialised when a site key is configured, and only on demand (the
 * sign-in and contact forms), so the public site never loads reCAPTCHA for
 * read-only visitors. Returns `null` when App Check is not configured so the
 * callers can keep working in demo/local mode.
 */
let ready: Promise<import("firebase/app-check").AppCheck | null> | null = null;

// Read directly so this module stays free of the env proxy (inlined at build time).
const SITE_KEY = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY;
const API_KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;

export function appCheckConfigured() {
  return Boolean(SITE_KEY && API_KEY);
}

async function init() {
  if (!appCheckConfigured() || typeof window === "undefined") return null;
  const [{ getFirebaseAuth }, { initializeAppCheck, ReCaptchaV3Provider }] = await Promise.all([
    import("@/lib/firebase/client"),
    import("firebase/app-check"),
  ]);
  const app = getFirebaseAuth().app;
  return initializeAppCheck(app, {
    provider: new ReCaptchaV3Provider(SITE_KEY!),
    isTokenAutoRefreshEnabled: true,
  });
}

/** Current App Check token, or null when not configured / unavailable. Never throws. */
export async function getAppCheckToken(): Promise<string | null> {
  try {
    ready ??= init();
    const instance = await ready;
    if (!instance) return null;
    const { getToken } = await import("firebase/app-check");
    return (await getToken(instance, false)).token;
  } catch {
    return null;
  }
}

export const APP_CHECK_HEADER = "x-firebase-appcheck";
