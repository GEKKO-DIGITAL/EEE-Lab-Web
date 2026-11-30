import { jwtVerify, SignJWT, type JWTPayload } from "jose";

import type { RoleValue, UserStatus } from "@eee/schemas";
import { isRole } from "@eee/rbac";

/**
 * App session token. Signed HS256 with SESSION_SECRET; verified without any
 * network call so middleware stays fast. Edge-safe (no Node-only imports).
 */
export type SessionClaims = {
  uid: string;
  email: string;
  name: string;
  picture: string | null;
  role: RoleValue;
  status: UserStatus;
  personId: string | null;
  /** Mirrors users.sessionVersion; a mismatch means the session was revoked. */
  sv: number;
  /** Unix seconds when claims were last re-read from the database. */
  rv: number;
  /** Optional JWT expiry (Unix seconds), populated by `verifySession`. */
  exp?: number;
};

const ISSUER = "eee-platform";
const AUDIENCE = "eee-web";

/** Claims must be re-read from the DB at least this often (middleware enforces). */
export const REVALIDATE_AFTER_SECONDS = 15 * 60;

function key(secret: string) {
  return new TextEncoder().encode(secret);
}

export async function signSession(
  claims: SessionClaims,
  secret: string,
  maxAgeSeconds: number,
): Promise<string> {
  const payload: JWTPayload & Omit<SessionClaims, "uid"> = {
    email: claims.email,
    name: claims.name,
    picture: claims.picture,
    role: claims.role,
    status: claims.status,
    personId: claims.personId,
    sv: claims.sv,
    rv: claims.rv,
  };
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(claims.uid)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${maxAgeSeconds}s`)
    .sign(key(secret));
}

export async function verifySession(token: string, secret: string): Promise<SessionClaims | null> {
  try {
    const { payload } = await jwtVerify(token, key(secret), {
      issuer: ISSUER,
      audience: AUDIENCE,
      algorithms: ["HS256"],
    });
    const role = payload.role;
    if (!payload.sub || !isRole(role)) return null;
    return {
      uid: payload.sub,
      email: String(payload.email ?? ""),
      name: String(payload.name ?? ""),
      picture: (payload.picture as string | null) ?? null,
      role,
      status: (payload.status as UserStatus) ?? "active",
      personId: (payload.personId as string | null) ?? null,
      sv: Number(payload.sv ?? 0),
      rv: Number(payload.rv ?? 0),
      exp: typeof payload.exp === "number" ? payload.exp : undefined,
    };
  } catch {
    return null;
  }
}

export function needsRevalidation(
  claims: SessionClaims,
  nowSeconds = Math.floor(Date.now() / 1000),
) {
  return nowSeconds - claims.rv > REVALIDATE_AFTER_SECONDS;
}
