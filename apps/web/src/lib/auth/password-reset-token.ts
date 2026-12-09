import { jwtVerify, SignJWT, type JWTPayload } from "jose";

/**
 * Short-lived, single-purpose token issued after a user verifies their email OTP.
 * Stored in an HttpOnly cookie scoped to `/api/auth/password-reset`.
 * Bound to `users.sessionVersion` (`sv`): once the password reset bumps `sv`,
 * any replay of this cookie is rejected automatically across all instances.
 */
export type PasswordResetClaims = {
  uid: string;
  email: string;
  sv: number;
};

export const PASSWORD_RESET_COOKIE = "eee_pw_reset";
export const PASSWORD_RESET_TTL_SECONDS = 10 * 60;

const ISSUER = "eee-platform";
const AUDIENCE = "eee-password-reset";
const PURPOSE = "password-reset";

function key(secret: string) {
  return new TextEncoder().encode(secret);
}

export async function signPasswordResetToken(
  claims: PasswordResetClaims,
  secret: string,
  maxAgeSeconds = PASSWORD_RESET_TTL_SECONDS,
): Promise<string> {
  const payload: JWTPayload & { email: string; sv: number; purpose: string } = {
    email: claims.email,
    sv: claims.sv,
    purpose: PURPOSE,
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

export async function verifyPasswordResetToken(
  token: string,
  secret: string,
): Promise<PasswordResetClaims | null> {
  try {
    const { payload } = await jwtVerify(token, key(secret), {
      issuer: ISSUER,
      audience: AUDIENCE,
      algorithms: ["HS256"],
    });
    if (!payload.sub || payload.purpose !== PURPOSE) return null;
    if (typeof payload.email !== "string" || !payload.email) return null;
    if (typeof payload.sv !== "number" || !Number.isFinite(payload.sv)) return null;
    return {
      uid: payload.sub,
      email: payload.email,
      sv: payload.sv,
    };
  } catch {
    return null;
  }
}
