"use client";

import { writeCachedViewer } from "@/features/auth/viewer-cache";
import type { ActionResult } from "@/lib/errors/action-result";

/** Browser helpers for the auth API. Firebase SDK is loaded lazily on demand. */

export async function exchangeIdToken(
  idToken: string,
  signUp?: unknown,
  invite?: string,
): Promise<ActionResult<{ redirectTo: string }>> {
  const { getAppCheckToken, APP_CHECK_HEADER } = await import("@/lib/firebase/app-check.client");
  const appCheck = await getAppCheckToken();
  const res = await fetch("/api/auth/session", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(appCheck ? { [APP_CHECK_HEADER]: appCheck } : {}),
    },
    body: JSON.stringify({ idToken, signUp, invite }),
  });
  return (await res.json()) as ActionResult<{ redirectTo: string }>;
}

export async function demoSignIn(role: string): Promise<ActionResult<{ redirectTo: string }>> {
  const res = await fetch("/api/auth/demo", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ role }),
  });
  return (await res.json()) as ActionResult<{ redirectTo: string }>;
}

let signingOutInThisTab = false;

/** True while this tab is actively executing `signOutEverywhere()`. */
export function isSigningOutInThisTab(): boolean {
  return signingOutInThisTab;
}

export async function signOutEverywhere() {
  signingOutInThisTab = true;
  writeCachedViewer(null);
  document.documentElement.removeAttribute("data-signed-in");
  try {
    try {
      const { getFirebaseAuth, hasFirebaseClientConfig } = await import("@/lib/firebase/client");
      if (hasFirebaseClientConfig()) {
        const { signOut } = await import("firebase/auth");
        await signOut(getFirebaseAuth());
      }
    } catch {
      /* ignore: cookie clearing is what matters */
    }
    const res = await fetch("/api/auth/session", { method: "DELETE" });
    if (!res.ok) throw new Error("sign-out-failed");
  } catch (err) {
    signingOutInThisTab = false;
    throw err;
  }
}

async function postAuthJson<T>(url: string, payload: unknown): Promise<ActionResult<T>> {
  const { getAppCheckToken, APP_CHECK_HEADER } = await import("@/lib/firebase/app-check.client");
  const appCheck = await getAppCheckToken();
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(appCheck ? { [APP_CHECK_HEADER]: appCheck } : {}),
    },
    body: JSON.stringify(payload),
  });
  return (await res.json()) as ActionResult<T>;
}

export function requestPasswordResetOtp(email: string) {
  return postAuthJson<{ email: string }>("/api/auth/password-reset/request", { email });
}

export function verifyPasswordResetOtp(email: string, code: string) {
  return postAuthJson<null>("/api/auth/password-reset/verify", { email, code });
}

export function confirmPasswordReset(password: string) {
  return postAuthJson<null>("/api/auth/password-reset/confirm", { password });
}

export async function changeOwnPasswordRequest(payload: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<ActionResult<null>> {
  const res = await fetch("/api/portal/change-password", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  return (await res.json()) as ActionResult<null>;
}

/** Map Firebase Auth error codes to calm, user-facing copy. */
export function friendlyAuthError(code: string | undefined): string {
  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "That email and password don't match.";
    case "auth/email-already-in-use":
      return "An account with this email already exists. Try signing in instead.";
    case "auth/weak-password":
      return "Please choose a longer password (at least 8 characters).";
    case "auth/invalid-email":
      return "That doesn't look like a valid email address.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a moment and try again.";
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "The sign-in window was closed before finishing.";
    case "auth/network-request-failed":
      return "We couldn't reach the sign-in service. Check your connection and try again.";
    default:
      return "We couldn't sign you in just now. Please try again.";
  }
}
