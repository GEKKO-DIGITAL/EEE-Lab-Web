import "server-only";

import { cookies } from "next/headers";
import { after } from "next/server";

import { env } from "@/env";
import { writeAudit } from "@/features/audit/audit.repo";
import { sendResetOtp, verifyResetOtp } from "@/lib/auth/otp-client";
import {
  PASSWORD_RESET_COOKIE,
  PASSWORD_RESET_TTL_SECONDS,
  signPasswordResetToken,
  verifyPasswordResetToken,
} from "@/lib/auth/password-reset-token";
import { clearSessionCookie } from "@/lib/auth/session";
import { AppError, blocked, validation } from "@/lib/errors/app-error";

import { revokeAllSessions } from "./service";
import { getUserByEmail, getUserByUid, updateUser } from "./users.repo";

const COOKIE_PATH = "/api/auth/password-reset";
const UNKNOWN_EMAIL_MESSAGE =
  "We couldn't find an account with that email. Please enter a valid registered email address.";
const EXPIRED_VERIFICATION_MESSAGE = "Your verification expired. Please request a new code.";

async function setResetCookie(token: string) {
  const jar = await cookies();
  jar.set(PASSWORD_RESET_COOKIE, token, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: COOKIE_PATH,
    maxAge: PASSWORD_RESET_TTL_SECONDS,
  });
}

async function clearResetCookie() {
  const jar = await cookies();
  jar.set(PASSWORD_RESET_COOKIE, "", {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: COOKIE_PATH,
    maxAge: 0,
  });
}

/**
 * Step 1: Email a 6-digit code when the address belongs to an active account.
 * The response is identical for unknown, suspended and real accounts (and the email is
 * sent after the response), so this endpoint can't be used to enumerate accounts.
 */
export async function requestPasswordReset(rawEmail: string): Promise<{ email: string }> {
  const email = rawEmail.trim().toLowerCase();
  const user = await getUserByEmail(email);
  if (user && user.status !== "suspended") {
    after(async () => {
      try {
        await sendResetOtp(user.email);
      } catch (e) {
        console.error("[auth] password-reset email failed", e);
      }
    });
  }
  return { email };
}

/**
 * Step 2: Verify the 6-digit code and mint a short-lived HttpOnly reset cookie bound to
 * the user's current `sessionVersion`. Unknown or suspended accounts fail exactly like an
 * expired code.
 */
export async function verifyPasswordResetCode(rawEmail: string, rawCode: string): Promise<void> {
  const email = rawEmail.trim().toLowerCase();
  const code = rawCode.trim();
  await verifyResetOtp(email, code);
  const user = await getUserByEmail(email);
  if (!user || user.status === "suspended") {
    throw validation({
      code: "This code has expired or is no longer valid. Please request a new code.",
    });
  }

  const token = await signPasswordResetToken(
    { uid: user.uid, email: user.email, sv: user.sessionVersion },
    env.SESSION_SECRET,
    PASSWORD_RESET_TTL_SECONDS,
  );
  await setResetCookie(token);
}

/**
 * Step 3: Validate the single-use reset cookie, update the password in Firebase Auth,
 * bump `sessionVersion` (revoking active sessions and invalidating the reset cookie),
 * and record an audit entry.
 */
export async function confirmPasswordReset(password: string): Promise<void> {
  const jar = await cookies();
  const rawToken = jar.get(PASSWORD_RESET_COOKIE)?.value;
  if (!rawToken) {
    throw blocked(EXPIRED_VERIFICATION_MESSAGE, "unauthenticated");
  }

  const claims = await verifyPasswordResetToken(rawToken, env.SESSION_SECRET);
  if (!claims) {
    await clearResetCookie();
    throw blocked(EXPIRED_VERIFICATION_MESSAGE, "unauthenticated");
  }

  const user = await getUserByUid(claims.uid);
  if (!user || user.email !== claims.email || user.sessionVersion !== claims.sv) {
    await clearResetCookie();
    throw blocked(EXPIRED_VERIFICATION_MESSAGE, "unauthenticated");
  }
  if (user.status === "suspended") {
    await clearResetCookie();
    throw new AppError("suspended");
  }

  if (env.AUTH_MODE === "firebase") {
    const { adminAuth } = await import("@/lib/firebase/admin");
    try {
      await adminAuth.updateUser(user.uid, { password });
    } catch (cause) {
      const code =
        typeof cause === "object" && cause !== null && "code" in cause
          ? String((cause as { code?: unknown }).code ?? "")
          : "";
      if (code === "auth/invalid-password") {
        throw validation({
          password: "Please choose a stronger password (at least 8 characters).",
        });
      }
      if (code === "auth/user-not-found") {
        await clearResetCookie();
        throw validation({ email: UNKNOWN_EMAIL_MESSAGE });
      }
      throw new AppError("unavailable", "Failed to update Firebase Auth password", { cause });
    }
    if (!user.providers.includes("password")) {
      await updateUser(user.uid, { providers: [...user.providers, "password"] });
    }
  }

  await revokeAllSessions(user.uid);
  await clearResetCookie();
  await clearSessionCookie();
  await writeAudit({
    actor: user,
    action: "auth.password-reset",
    targetType: "user",
    targetId: user.uid,
    targetLabel: user.displayName,
  });
}
