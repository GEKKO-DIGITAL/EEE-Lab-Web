import "server-only";

import type { User } from "@eee/schemas";

import { env } from "@/env";
import { writeAudit } from "@/features/audit/audit.repo";
import { issueSessionCookie } from "@/lib/auth/session";
import { AppError, blocked, validation } from "@/lib/errors/app-error";

import { revokeAllSessions } from "./service";
import { getUserByUid, updateUser } from "./users.repo";

const WRONG_CURRENT_PASSWORD_MESSAGE = "Current password is incorrect.";
const SAME_PASSWORD_MESSAGE = "Choose a new password different from your current password.";
const NO_PASSWORD_PROVIDER_MESSAGE =
  "Your account uses Google sign-in and does not have a password yet. Use Forgot password on the sign-in page to set one.";

type VerifyCurrentPasswordFn = (email: string, password: string) => Promise<void>;

export type ChangePasswordDeps = {
  verifyCurrentPassword?: VerifyCurrentPasswordFn;
};

type FirebaseIdentityError = {
  error?: {
    message?: string;
  };
};

async function verifyPasswordWithFirebase(email: string, password: string): Promise<void> {
  const apiKey = env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!apiKey) {
    throw new AppError("unavailable", "Password verification is not configured");
  }

  const baseUrl = env.FIREBASE_AUTH_EMULATOR_HOST
    ? `http://${env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword`
    : "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword";

  let res: Response;
  try {
    res = await fetch(`${baseUrl}?key=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: false }),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch (cause) {
    throw new AppError("unavailable", "Could not verify your current password right now.", {
      cause,
    });
  }

  if (res.ok) return;

  let code = "";
  try {
    const body = (await res.json()) as FirebaseIdentityError;
    code = body.error?.message?.trim() ?? "";
  } catch {
    code = "";
  }

  if (
    code === "INVALID_LOGIN_CREDENTIALS" ||
    code === "INVALID_PASSWORD" ||
    code === "EMAIL_NOT_FOUND"
  ) {
    throw validation({ currentPassword: WRONG_CURRENT_PASSWORD_MESSAGE });
  }
  if (code === "USER_DISABLED") {
    throw new AppError("suspended");
  }
  if (code.startsWith("TOO_MANY_ATTEMPTS_TRY_LATER")) {
    throw new AppError(
      "rate-limited",
      "Too many failed attempts. Please wait a moment and try again.",
    );
  }
  throw new AppError("unavailable", "Could not verify your current password right now.");
}

/**
 * Change the signed-in user's password after verifying their current password.
 * Revokes all other sessions by bumping `sessionVersion` (and Firebase refresh tokens)
 * while re-issuing a fresh session cookie so the current browser stays signed in.
 */
export async function changeOwnPassword(
  user: User,
  input: { currentPassword: string; newPassword: string },
  meta?: { ip?: string | null; userAgent?: string | null },
  deps?: ChangePasswordDeps,
): Promise<void> {
  if (user.status === "suspended") throw new AppError("suspended");
  if (user.role === "pending" || user.status !== "active") {
    throw new AppError("pending-approval");
  }
  if (input.currentPassword === input.newPassword) {
    throw validation({ newPassword: SAME_PASSWORD_MESSAGE });
  }

  if (env.AUTH_MODE === "firebase") {
    const { adminAuth } = await import("@/lib/firebase/admin");
    let fbUser;
    try {
      fbUser = await adminAuth.getUser(user.uid);
    } catch (cause) {
      throw new AppError("unavailable", "Failed to look up Firebase Auth account", { cause });
    }

    const hasPasswordProvider = fbUser.providerData.some((p) => p.providerId === "password");
    if (!hasPasswordProvider) {
      throw blocked(NO_PASSWORD_PROVIDER_MESSAGE, "conflict");
    }

    const verify = deps?.verifyCurrentPassword ?? verifyPasswordWithFirebase;
    await verify(fbUser.email ?? user.email, input.currentPassword);

    try {
      await adminAuth.updateUser(user.uid, { password: input.newPassword });
    } catch (cause) {
      const code =
        typeof cause === "object" && cause !== null && "code" in cause
          ? String((cause as { code?: unknown }).code ?? "")
          : "";
      if (code === "auth/invalid-password") {
        throw validation({
          newPassword: "Please choose a stronger password (at least 8 characters).",
        });
      }
      throw new AppError("unavailable", "Failed to update Firebase Auth password", { cause });
    }

    if (!user.providers.includes("password")) {
      await updateUser(user.uid, { providers: [...user.providers, "password"] });
    }
  } else {
    if (!user.providers.includes("password")) {
      throw blocked(NO_PASSWORD_PROVIDER_MESSAGE, "conflict");
    }
    if (deps?.verifyCurrentPassword) {
      await deps.verifyCurrentPassword(user.email, input.currentPassword);
    }
  }

  // Invalidate other sessions/devices without forcing a Socket.IO redirect on the current tab.
  await revokeAllSessions(user.uid, { skipSocketRevoke: true });
  const refreshed = await getUserByUid(user.uid);
  if (refreshed) {
    await issueSessionCookie(refreshed);
  }

  await writeAudit({
    actor: user,
    action: "auth.password-change",
    targetType: "user",
    targetId: user.uid,
    targetLabel: user.displayName,
    ip: meta?.ip ?? null,
    userAgent: meta?.userAgent ?? null,
  });
}
