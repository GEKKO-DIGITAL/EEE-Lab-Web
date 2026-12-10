import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";

import type { SessionUser, User } from "@eee/schemas";

import { env } from "@/env";
import { getUserByUid } from "@/features/auth/users.repo";

import { signSession, verifySession, type SessionClaims } from "./token";

const MAX_AGE = env.SESSION_MAX_AGE_DAYS * 24 * 60 * 60;

/**
 * Non-HttpOnly presence hint so public ISR-cached pages know whether to hydrate
 * the header user menu client-side without forcing SSR or making anonymous API calls.
 * Contains no secrets or user identifiers.
 */
export const SIGNED_IN_HINT_COOKIE = "eee_signed_in";

export function claimsFromUser(user: User): SessionClaims {
  return {
    uid: user.uid,
    email: user.email,
    name: user.displayName,
    picture: user.photoURL,
    role: user.role,
    status: user.status,
    personId: user.personId,
    sv: user.sessionVersion,
    rv: Math.floor(Date.now() / 1000),
  };
}

export async function issueSessionCookie(user: User) {
  const token = await signSession(claimsFromUser(user), env.SESSION_SECRET, MAX_AGE);
  const jar = await cookies();
  const secure = env.NODE_ENV === "production" && env.NEXT_PUBLIC_SITE_URL.startsWith("https://");
  jar.set(env.SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
  jar.set(SIGNED_IN_HINT_COOKIE, "1", {
    httpOnly: false,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function clearSessionCookie() {
  const jar = await cookies();
  const secure = env.NODE_ENV === "production" && env.NEXT_PUBLIC_SITE_URL.startsWith("https://");
  jar.set(env.SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  jar.set(SIGNED_IN_HINT_COOKIE, "", {
    httpOnly: false,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

/** Raw claims from the cookie (no DB). Cached per request. */
export const getSessionClaims = cache(async (): Promise<SessionClaims | null> => {
  const jar = await cookies();
  const token = jar.get(env.SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySession(token, env.SESSION_SECRET);
});

/**
 * Current user as seen by the DB (status and sessionVersion re-checked).
 * Use this in server actions and privileged pages; `getSessionClaims` is
 * enough for cheap UI decisions like "show the sign-in button".
 */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  const claims = await getSessionClaims();
  if (!claims) return null;
  const user = await getUserByUid(claims.uid);
  if (!user) return null;
  if (user.sessionVersion !== claims.sv) return null; // revoked
  return user;
});

export function toSessionUser(user: User): SessionUser {
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
    role: user.role,
    status: user.status,
    personId: user.personId,
  };
}

/** Lightweight view for layouts/headers (no DB hit). */
export async function getViewer(): Promise<SessionUser | null> {
  const c = await getSessionClaims();
  if (!c || c.status === "suspended") return null;
  return {
    uid: c.uid,
    email: c.email,
    displayName: c.name,
    photoURL: c.picture,
    role: c.role,
    status: c.status,
    personId: c.personId,
  };
}
