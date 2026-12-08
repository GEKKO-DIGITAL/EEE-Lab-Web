// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { User } from "@eee/schemas";

import { AppError } from "@/lib/errors/app-error";
import { PASSWORD_RESET_COOKIE } from "@/lib/auth/password-reset-token";

const cookieJar = new Map<string, string>();
const mockSendResetOtp = vi.fn<(email: string) => Promise<void>>();
const mockVerifyResetOtp = vi.fn<(email: string, code: string) => Promise<{ verified: true }>>();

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

vi.mock("@/lib/auth/otp-client", () => ({
  sendResetOtp: (email: string) => mockSendResetOtp(email),
  verifyResetOtp: (email: string, code: string) => mockVerifyResetOtp(email, code),
}));

import {
  confirmPasswordReset,
  requestPasswordReset,
  verifyPasswordResetCode,
} from "./password-reset";
import { getUserByUid, upsertUser } from "./users.repo";

function makeUser(overrides: Partial<User> = {}): User {
  const now = new Date().toISOString();
  return {
    uid: "pw-reset-user-1",
    tenantId: "eee",
    email: "alice@iiuc.ac.bd",
    emailVerified: true,
    displayName: "Alice Rahman",
    photoURL: null,
    role: "student",
    status: "active",
    personId: null,
    providers: ["password"],
    requestedRole: null,
    requestedStudentId: null,
    requestedBatch: null,
    requestedGraduationYear: null,
    note: null,
    proof: null,
    sessionVersion: 1,
    lastLoginAt: now,
    approvedAt: now,
    approvedBy: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe("password reset flow", () => {
  beforeEach(async () => {
    cookieJar.clear();
    mockSendResetOtp.mockReset();
    mockVerifyResetOtp.mockReset();
    await upsertUser(makeUser());
    await upsertUser(
      makeUser({
        uid: "pw-reset-suspended",
        email: "suspended@iiuc.ac.bd",
        status: "suspended",
      }),
    );
  });

  it("rejects an email not in the database without calling the OTP service", async () => {
    await expect(requestPasswordReset("nobody@iiuc.ac.bd")).rejects.toSatisfy(
      (e: unknown) =>
        AppError.is(e) &&
        e.code === "validation" &&
        typeof e.fieldErrors?.email === "string" &&
        e.fieldErrors.email.length > 0,
    );
    expect(mockSendResetOtp).not.toHaveBeenCalled();
  });

  it("rejects a suspended account without calling the OTP service", async () => {
    await expect(requestPasswordReset("suspended@iiuc.ac.bd")).rejects.toSatisfy(
      (e: unknown) => AppError.is(e) && e.code === "suspended",
    );
    expect(mockSendResetOtp).not.toHaveBeenCalled();
  });

  it("runs request -> verify -> confirm, bumps sessionVersion, and blocks cookie replay", async () => {
    mockSendResetOtp.mockResolvedValue(undefined);
    mockVerifyResetOtp.mockResolvedValue({ verified: true });

    const requested = await requestPasswordReset("  ALICE@IIUC.AC.BD ");
    expect(requested).toEqual({ email: "alice@iiuc.ac.bd" });
    expect(mockSendResetOtp).toHaveBeenCalledWith("alice@iiuc.ac.bd");

    await verifyPasswordResetCode("alice@iiuc.ac.bd", "654321");
    expect(mockVerifyResetOtp).toHaveBeenCalledWith("alice@iiuc.ac.bd", "654321");
    const resetCookie = cookieJar.get(PASSWORD_RESET_COOKIE);
    expect(resetCookie).toBeTruthy();

    await confirmPasswordReset("NewSecurePass123!");
    expect(cookieJar.get(PASSWORD_RESET_COOKIE)).toBeUndefined();

    const updated = await getUserByUid("pw-reset-user-1");
    expect(updated?.sessionVersion).toBe(2);

    // Replaying the captured cookie must fail because sessionVersion bumped.
    cookieJar.set(PASSWORD_RESET_COOKIE, resetCookie!);
    await expect(confirmPasswordReset("AnotherPass456!")).rejects.toSatisfy(
      (e: unknown) => AppError.is(e) && e.code === "unauthenticated",
    );
    expect(cookieJar.get(PASSWORD_RESET_COOKIE)).toBeUndefined();
  });

  it("rejects confirm when no verification cookie is present", async () => {
    await expect(confirmPasswordReset("NewSecurePass123!")).rejects.toSatisfy(
      (e: unknown) => AppError.is(e) && e.code === "unauthenticated",
    );
  });
});
