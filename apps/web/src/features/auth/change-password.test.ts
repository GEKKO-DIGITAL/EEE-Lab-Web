// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { User } from "@eee/schemas";

import { env } from "@/env";
import { verifySession } from "@/lib/auth/token";
import { AppError, validation } from "@/lib/errors/app-error";

const cookieJar = new Map<string, string>();

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) => {
      const value = cookieJar.get(name);
      return value !== undefined ? { name, value } : undefined;
    },
    set: (name: string, value: string, opts?: { maxAge?: number }) => {
      if (opts?.maxAge === 0 || value === "") cookieJar.delete(name);
      else cookieJar.set(name, value);
    },
  })),
}));

import { changeOwnPassword } from "./change-password";
import { getUserByUid, upsertUser } from "./users.repo";

function makeUser(overrides: Partial<User> = {}): User {
  const now = new Date().toISOString();
  return {
    uid: "pw-change-user-1",
    tenantId: "eee",
    email: "tanzim@iiuc.ac.bd",
    emailVerified: true,
    displayName: "Tanzim Ahmed",
    photoURL: null,
    role: "student",
    status: "active",
    personId: "person-1",
    providers: ["password"],
    requestedRole: null,
    requestedStudentId: null,
    requestedBatch: null,
    requestedGraduationYear: null,
    note: null,
    proof: null,
    sessionVersion: 3,
    lastLoginAt: now,
    approvedAt: now,
    approvedBy: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe("changeOwnPassword", () => {
  beforeEach(async () => {
    cookieJar.clear();
    await upsertUser(makeUser());
  });

  it("verifies current password, bumps sessionVersion, and re-issues a fresh session cookie", async () => {
    const user = (await getUserByUid("pw-change-user-1"))!;
    const verify = vi.fn(async () => undefined);

    await changeOwnPassword(
      user,
      { currentPassword: "OldPassword1!", newPassword: "NewPassword2@" },
      { ip: "127.0.0.1", userAgent: "vitest" },
      { verifyCurrentPassword: verify },
    );

    expect(verify).toHaveBeenCalledWith("tanzim@iiuc.ac.bd", "OldPassword1!");

    const updated = await getUserByUid("pw-change-user-1");
    expect(updated?.sessionVersion).toBe(4);

    const token = cookieJar.get(env.SESSION_COOKIE_NAME);
    expect(token).toBeTruthy();
    const claims = await verifySession(token!, env.SESSION_SECRET);
    expect(claims?.uid).toBe("pw-change-user-1");
    expect(claims?.sv).toBe(4);
  });

  it("rejects when the new password matches the current password", async () => {
    const user = (await getUserByUid("pw-change-user-1"))!;
    const verify = vi.fn(async () => undefined);

    await expect(
      changeOwnPassword(
        user,
        { currentPassword: "SamePassword1!", newPassword: "SamePassword1!" },
        undefined,
        { verifyCurrentPassword: verify },
      ),
    ).rejects.toSatisfy(
      (e: unknown) =>
        AppError.is(e) && e.code === "validation" && typeof e.fieldErrors?.newPassword === "string",
    );
    expect(verify).not.toHaveBeenCalled();
  });

  it("propagates a wrong-current-password validation error without bumping sessionVersion", async () => {
    const user = (await getUserByUid("pw-change-user-1"))!;
    const verify = vi.fn(async () => {
      throw validation({ currentPassword: "Current password is incorrect." });
    });

    await expect(
      changeOwnPassword(
        user,
        { currentPassword: "WrongPassword1!", newPassword: "NewPassword2@" },
        undefined,
        { verifyCurrentPassword: verify },
      ),
    ).rejects.toSatisfy(
      (e: unknown) =>
        AppError.is(e) &&
        e.code === "validation" &&
        e.fieldErrors?.currentPassword === "Current password is incorrect.",
    );

    const unchanged = await getUserByUid("pw-change-user-1");
    expect(unchanged?.sessionVersion).toBe(3);
    expect(cookieJar.get(env.SESSION_COOKIE_NAME)).toBeUndefined();
  });

  it("rejects suspended and pending accounts", async () => {
    const suspended = makeUser({ uid: "pw-change-suspended", status: "suspended" });
    await expect(
      changeOwnPassword(suspended, {
        currentPassword: "OldPassword1!",
        newPassword: "NewPassword2@",
      }),
    ).rejects.toSatisfy((e: unknown) => AppError.is(e) && e.code === "suspended");

    const pending = makeUser({ uid: "pw-change-pending", role: "pending", status: "pending" });
    await expect(
      changeOwnPassword(pending, {
        currentPassword: "OldPassword1!",
        newPassword: "NewPassword2@",
      }),
    ).rejects.toSatisfy((e: unknown) => AppError.is(e) && e.code === "pending-approval");
  });

  it("rejects Google-only accounts that do not have a password provider", async () => {
    const googleOnly = makeUser({
      uid: "pw-change-google",
      providers: ["google"],
    });
    await upsertUser(googleOnly);

    await expect(
      changeOwnPassword(googleOnly, {
        currentPassword: "OldPassword1!",
        newPassword: "NewPassword2@",
      }),
    ).rejects.toSatisfy((e: unknown) => AppError.is(e) && e.code === "conflict");
  });
});
