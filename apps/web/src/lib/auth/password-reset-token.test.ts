// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  signPasswordResetToken,
  verifyPasswordResetToken,
  type PasswordResetClaims,
} from "./password-reset-token";
import { signSession, type SessionClaims } from "./token";

const SECRET = "unit-test-secret-unit-test-secret-unit-test";
const claims: PasswordResetClaims = {
  uid: "user-1",
  email: "student@iiuc.ac.bd",
  sv: 2,
};

describe("password reset token", () => {
  it("signs and verifies reset claims", async () => {
    const token = await signPasswordResetToken(claims, SECRET, 600);
    const out = await verifyPasswordResetToken(token, SECRET);
    expect(out).toEqual(claims);
  });

  it("rejects wrong secret, tampering, and expiry", async () => {
    const token = await signPasswordResetToken(claims, SECRET, 600);
    expect(await verifyPasswordResetToken(token, SECRET + "x")).toBeNull();

    const [h, p, s] = token.split(".");
    const tamperedPayload = {
      ...JSON.parse(Buffer.from(p!, "base64url").toString("utf8")),
      email: "admin@iiuc.ac.bd",
    };
    const tampered = `${h}.${Buffer.from(JSON.stringify(tamperedPayload)).toString("base64url")}.${s}`;
    expect(await verifyPasswordResetToken(tampered, SECRET)).toBeNull();

    const expired = await signPasswordResetToken(claims, SECRET, -10);
    expect(await verifyPasswordResetToken(expired, SECRET)).toBeNull();
  });

  it("rejects a normal session JWT", async () => {
    const sessionClaims: SessionClaims = {
      uid: "user-1",
      email: "student@iiuc.ac.bd",
      name: "Student",
      picture: null,
      role: "student",
      status: "active",
      personId: null,
      sv: 2,
      rv: Math.floor(Date.now() / 1000),
    };
    const sessionToken = await signSession(sessionClaims, SECRET, 600);
    expect(await verifyPasswordResetToken(sessionToken, SECRET)).toBeNull();
  });
});
