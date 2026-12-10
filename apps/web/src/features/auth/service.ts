import "server-only";

import { homeFor, isRole } from "@eee/rbac";
import {
  deriveGraduationYearFromSignUp,
  normalizeStudentId,
  signUpInput,
  type SignUpInput,
  type User,
} from "@eee/schemas";

import { env, isDemoAuth } from "@/env";
import { AppError } from "@/lib/errors/app-error";
import { getDb } from "@/lib/db";
import { clearSessionCookie, getSessionClaims, issueSessionCookie } from "@/lib/auth/session";
import { getRealtimeBus } from "@/lib/realtime/hub";
import { writeAudit } from "@/features/audit/audit.repo";

import { bumpSessionVersion, getUserByUid, touchLogin, updateUser, upsertUser } from "./users.repo";

/** Only accept genuine Google profile picture URLs (matches `next.config.ts` remotePatterns). */
function sanitizeGooglePhotoUrl(raw: string | null | undefined): string | null {
  if (!raw || raw.length > 500) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.hostname !== "lh3.googleusercontent.com") return null;
    return u.toString();
  } catch {
    return null;
  }
}

type DecodedIdentity = {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
  picture: string | null;
  provider: "password" | "google";
};

async function decodeIdToken(idToken: string): Promise<DecodedIdentity> {
  const { adminAuth } = await import("@/lib/firebase/admin");
  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(idToken, true);
  } catch {
    throw new AppError("unauthenticated", "Invalid or expired sign-in token");
  }
  if (!decoded.email)
    throw new AppError("validation", "An email address is required", {
      fieldErrors: { email: "Required" },
    });
  const provider = decoded.firebase.sign_in_provider === "google.com" ? "google" : "password";
  return {
    uid: decoded.uid,
    email: decoded.email.toLowerCase(),
    emailVerified: Boolean(decoded.email_verified),
    name: decoded.name ?? decoded.email.split("@")[0]!,
    picture: decoded.picture ?? null,
    provider,
  };
}

/**
 * Exchange a Firebase ID token for an app session. Creates the `users` doc
 * on first sign-in (status pending) unless an invite or sign-up payload applies.
 */
export async function signInWithIdToken(
  idToken: string,
  signUp?: unknown,
  inviteToken?: string,
): Promise<{ redirectTo: string; user: User }> {
  const identity = await decodeIdToken(idToken);
  const parsed = signUp ? signUpInput.parse(signUp) : null;
  const db = await getDb();
  const now = db.now();

  const googlePhoto =
    identity.provider === "google" ? sanitizeGooglePhotoUrl(identity.picture) : null;

  let user = await getUserByUid(identity.uid);
  if (!user) {
    user = {
      uid: identity.uid,
      tenantId: "eee",
      email: identity.email,
      emailVerified: identity.emailVerified,
      displayName: parsed?.displayName ?? identity.name,
      photoURL: googlePhoto,
      role: "pending",
      status: "pending",
      personId: null,
      providers: [identity.provider],
      requestedRole: parsed?.requestedRole ?? null,
      requestedStudentId: parsed?.requestedStudentId
        ? normalizeStudentId(parsed.requestedStudentId) || null
        : null,
      requestedBatch: parsed?.requestedBatch || null,
      requestedGraduationYear: parsed ? deriveGraduationYearFromSignUp(parsed) : null,
      note: parsed?.note ?? null,
      proof: null,
      sessionVersion: 0,
      lastLoginAt: now,
      approvedAt: null,
      approvedBy: null,
      createdAt: now,
      updatedAt: now,
    };
    if (inviteToken) user = await applyInvite(user, inviteToken);
    await upsertUser(user);
    await syncClaims(user);
  } else {
    if (user.status === "suspended") throw new AppError("suspended");
    if (inviteToken && user.status === "pending") {
      user = await applyInvite(user, inviteToken);
      if (googlePhoto && !user.photoURL) user = { ...user, photoURL: googlePhoto };
      await upsertUser(user);
      await syncClaims(user);
    } else {
      if (googlePhoto && user.photoURL !== googlePhoto) {
        await updateUser(user.uid, { photoURL: googlePhoto, lastLoginAt: now });
        user = { ...user, photoURL: googlePhoto, lastLoginAt: now };
      } else {
        await touchLogin(user.uid);
      }
    }
    if (googlePhoto && user.personId) {
      const { getPersonById, updatePerson } = await import("@/features/people/people.repo");
      const linked = await getPersonById(user.personId);
      if (linked && !linked.photoPath) {
        await updatePerson(linked.id, { photoPath: googlePhoto });
      }
    }
  }

  await issueSessionCookie(user);
  return { redirectTo: homeFor(user.role), user };
}

/** Staff invite: upgrade the account in place (role, status, linked person). */
async function applyInvite(user: User, token: string): Promise<User> {
  // The invite token (40 random chars, only ever delivered to `invite.email`) is the proof of
  // inbox ownership here; password sign-ups are not Firebase-verified, so we do not also require
  // `emailVerified`. consumeInvite() still enforces the exact email match atomically.
  const { consumeInvite } = await import("@/features/invites/service");
  const invite = await consumeInvite(token, user.email, user.uid, user.photoURL);
  const db = await getDb();
  const now = db.now();
  const next: User = {
    ...user,
    role: invite.role,
    status: "active",
    personId: invite.personId ?? user.personId,
    requestedRole: null,
    approvedAt: now,
    approvedBy: invite.invitedBy,
    updatedAt: now,
  };
  await writeAudit({
    actor: next,
    action: "invite.accept",
    targetType: "user",
    targetId: next.uid,
    targetLabel: next.displayName,
  });
  return next;
}

/** Pending users can complete missing sign-up details after a Google sign-in. */
export async function completeSignUp(uid: string, input: SignUpInput) {
  const user = await getUserByUid(uid);
  if (!user) throw new AppError("unauthenticated");
  if (user.status !== "pending") throw new AppError("conflict", "Account already reviewed");
  const db = await getDb();
  const updated: User = {
    ...user,
    displayName: input.displayName,
    requestedRole: input.requestedRole,
    requestedStudentId: input.requestedStudentId
      ? normalizeStudentId(input.requestedStudentId) || null
      : null,
    requestedBatch: input.requestedBatch || null,
    requestedGraduationYear: deriveGraduationYearFromSignUp(input),
    note: input.note ?? null,
    updatedAt: db.now(),
  };
  await upsertUser(updated);
  await issueSessionCookie(updated);
  return updated;
}

/** Re-read the user and re-issue the cookie (role changes, revalidation). */
export async function refreshSession(): Promise<{ ok: boolean; redirectTo?: string }> {
  const claims = await getSessionClaims();
  if (!claims) return { ok: false };
  const user = await getUserByUid(claims.uid);
  if (!user || user.sessionVersion !== claims.sv || user.status === "suspended") {
    await clearSessionCookie();
    return { ok: false, redirectTo: "/sign-in?reason=session" };
  }
  await issueSessionCookie(user);
  return { ok: true };
}

export async function signOut() {
  const claims = await getSessionClaims();
  await clearSessionCookie();
  if (claims) {
    // Invalidate the signed cookie server-side too, so a copied/stolen cookie stops working
    // at logout instead of at JWT expiry. (This signs out the account's other devices.)
    await bumpSessionVersion(claims.uid).catch(() => undefined);
    getRealtimeBus().revokeUserSockets(claims.uid, "logout");
  }
  if (claims && env.AUTH_MODE === "firebase") {
    try {
      const { adminAuth } = await import("@/lib/firebase/admin");
      await adminAuth.revokeRefreshTokens(claims.uid);
    } catch {
      /* best effort */
    }
  }
}

/** Sign everyone out of this account (role change, suspension, compromise). */
export async function revokeAllSessions(uid: string, opts: { skipSocketRevoke?: boolean } = {}) {
  await bumpSessionVersion(uid);
  if (!opts.skipSocketRevoke) {
    getRealtimeBus().revokeUserSockets(uid, "revoked");
  }
  if (env.AUTH_MODE === "firebase") {
    try {
      const { adminAuth } = await import("@/lib/firebase/admin");
      await adminAuth.revokeRefreshTokens(uid);
    } catch {
      /* best effort */
    }
  }
}

/** Mirror role/status into Firebase custom claims (used by Functions and rules). */
export async function syncClaims(user: User) {
  if (env.AUTH_MODE !== "firebase") return;
  try {
    const { adminAuth } = await import("@/lib/firebase/admin");
    await adminAuth.setCustomUserClaims(user.uid, {
      role: user.role,
      status: user.status,
      tenantId: user.tenantId,
      personId: user.personId,
    });
  } catch (e) {
    console.error("[auth] failed to sync claims", e);
  }
}

/** Development-only: sign in as a fixture user by role. */
export async function demoSignIn(role: string): Promise<{ redirectTo: string }> {
  if (!isDemoAuth) throw new AppError("forbidden");
  if (!isRole(role))
    throw new AppError("validation", "Unknown role", { fieldErrors: { role: "Unknown role" } });
  const uid = role === "pending" ? "pending-0" : `demo-${role}`;
  const user = await getUserByUid(uid);
  if (!user) throw new AppError("not-found", "Demo user");
  await touchLogin(uid);
  await issueSessionCookie(user);
  await writeAudit({
    actor: user,
    action: "auth.demo-sign-in",
    targetType: "user",
    targetId: uid,
    targetLabel: user.displayName,
  });
  return { redirectTo: homeFor(user.role) };
}
