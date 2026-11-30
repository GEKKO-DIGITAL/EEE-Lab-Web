// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  needsRevalidation,
  REVALIDATE_AFTER_SECONDS,
  signSession,
  verifySession,
  type SessionClaims,
} from "./token";

const SECRET = "unit-test-secret-unit-test-secret-unit-test";
const claims: SessionClaims = {
  uid: "u1",
  email: "a@b.c",
  name: "A",
  picture: null,
  role: "teacher",
  status: "active",
  personId: "p1",
  sv: 3,
  rv: Math.floor(Date.now() / 1000),
};

describe("session token", () => {
  it("signs and verifies claims", async () => {
    const token = await signSession(claims, SECRET, 300);
    const out = await verifySession(token, SECRET);
    expect(out).toMatchObject({ uid: "u1", role: "teacher", sv: 3, personId: "p1" });
  });

  it("rejects a wrong secret, tampering and expiry", async () => {
    const token = await signSession(claims, SECRET, 300);
    expect(await verifySession(token, SECRET + "x")).toBeNull();
    const [h, p, s] = token.split(".");
    const tampered = `${h}.${Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(p!, "base64url").toString()), role: "masteradmin" })).toString("base64url")}.${s}`;
    expect(await verifySession(tampered, SECRET)).toBeNull();
    const expired = await signSession(claims, SECRET, -10);
    expect(await verifySession(expired, SECRET)).toBeNull();
  });

  it("flags stale claims for revalidation", () => {
    const now = 1_000_000;
    expect(needsRevalidation({ ...claims, rv: now - 10 }, now)).toBe(false);
    expect(needsRevalidation({ ...claims, rv: now - REVALIDATE_AFTER_SECONDS - 1 }, now)).toBe(
      true,
    );
  });
});
