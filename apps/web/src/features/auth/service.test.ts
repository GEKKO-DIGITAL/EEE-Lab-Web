// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";

import type { User } from "@eee/schemas";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache: <T extends (...args: never[]) => unknown>(fn: T) => fn,
}));

const sessionMocks = vi.hoisted(() => ({
  currentUser: null as User | null,
  issueSessionCookie: vi.fn(async () => undefined),
  clearSessionCookie: vi.fn(async () => undefined),
  getSessionClaims: vi.fn(async () => null),
}));

vi.mock("@/lib/auth/session", () => ({
  getCurrentUser: vi.fn(async () => sessionMocks.currentUser),
  issueSessionCookie: sessionMocks.issueSessionCookie,
  clearSessionCookie: sessionMocks.clearSessionCookie,
  getSessionClaims: sessionMocks.getSessionClaims,
}));

const verifyIdTokenMock = vi.hoisted(() => vi.fn());

vi.mock("@/lib/firebase/admin", () => ({
  adminAuth: {
    verifyIdToken: verifyIdTokenMock,
    setCustomUserClaims: vi.fn(async () => undefined),
    revokeRefreshTokens: vi.fn(async () => undefined),
  },
}));

import { completeSignUpAction } from "@/features/auth/actions";
import { signInWithIdToken } from "@/features/auth/service";
import { getUserByUid, upsertUser } from "@/features/auth/users.repo";

const NOW = "2026-12-08T00:00:00.000Z";

function resetMemoryDb() {
  globalThis.__eeeMemoryDb = undefined;
  globalThis.__eeeMemorySeeded = undefined;
}

function mkPendingUser(overrides: Partial<User> = {}): User {
  return {
    uid: "google-user-1",
    tenantId: "eee",
    email: "student@example.com",
    emailVerified: true,
    displayName: "Google Student",
    photoURL: null,
    role: "pending",
    status: "pending",
    personId: null,
    providers: ["google"],
    requestedRole: null,
    requestedStudentId: null,
    requestedBatch: null,
    requestedGraduationYear: null,
    note: null,
    proof: null,
    sessionVersion: 0,
    lastLoginAt: NOW,
    approvedAt: null,
    approvedBy: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

describe("auth sign-up Student ID & Batch validation", () => {
  beforeEach(() => {
    resetMemoryDb();
    sessionMocks.currentUser = null;
    sessionMocks.issueSessionCookie.mockClear();
    verifyIdTokenMock.mockReset();
  });

  afterEach(() => {
    resetMemoryDb();
  });

  it("allows free-form Student IDs during email/Google sign-up and rejects overly long IDs", async () => {
    verifyIdTokenMock.mockResolvedValue({
      uid: "new-google-uid",
      email: "new.student@example.com",
      email_verified: true,
      name: "New Student",
      firebase: { sign_in_provider: "google.com" },
    });

    const freeform = await signInWithIdToken("fake-valid-id-token-000000", {
      displayName: "New Student",
      requestedRole: "student",
      requestedStudentId: "C220122",
      requestedBatch: "2022",
    });
    expect(freeform.redirectTo).toBe("/portal/pending");
    expect(freeform.user.requestedStudentId).toBe("C220122");

    verifyIdTokenMock.mockResolvedValue({
      uid: "new-email-uid",
      email: "email.student@example.com",
      email_verified: false,
      name: "Email Student",
      firebase: { sign_in_provider: "password" },
    });

    await expect(
      signInWithIdToken("fake-valid-id-token-000000", {
        displayName: "Email Student",
        requestedRole: "student",
        requestedStudentId: "X".repeat(41),
        requestedBatch: "2019",
      }),
    ).rejects.toBeInstanceOf(ZodError);

    expect(await getUserByUid("new-email-uid")).toBeNull();
  });

  it("allows existing pending account to submit any Student ID format via Google", async () => {
    await upsertUser(mkPendingUser({ uid: "existing-google-uid" }));
    verifyIdTokenMock.mockResolvedValue({
      uid: "existing-google-uid",
      email: "student@example.com",
      email_verified: true,
      name: "Google Student",
      firebase: { sign_in_provider: "google.com" },
    });

    const result = await signInWithIdToken("fake-valid-id-token-000000", {
      displayName: "Google Student",
      requestedRole: "student",
      requestedStudentId: "ET221042",
      requestedBatch: "2022",
    });

    expect(result.redirectTo).toBe("/portal/pending");
    expect(sessionMocks.issueSessionCookie).toHaveBeenCalledTimes(1);
  });

  it("allows sign-up with E + 6 digit Student ID and derives graduation from Batch", async () => {
    verifyIdTokenMock.mockResolvedValue({
      uid: "valid-student-uid",
      email: "valid@example.com",
      email_verified: true,
      name: "Valid Student",
      firebase: { sign_in_provider: "google.com" },
    });

    const result = await signInWithIdToken("fake-valid-id-token-000000", {
      displayName: "Valid Student",
      requestedRole: "student",
      requestedStudentId: "e210022",
      requestedBatch: "2021",
    });

    expect(result.redirectTo).toBe("/portal/pending");
    expect(result.user.requestedStudentId).toBe("E210022");
    expect(result.user.requestedBatch).toBe("2021");
    expect(result.user.requestedGraduationYear).toBe(2025);
    expect(sessionMocks.issueSessionCookie).toHaveBeenCalledTimes(1);
  });

  it("completeSignUpAction accepts free-form Student IDs and rejects overly long IDs", async () => {
    const pending = mkPendingUser({ uid: "pending-complete-uid" });
    await upsertUser(pending);
    sessionMocks.currentUser = pending;

    const bad = await completeSignUpAction({
      displayName: "Google Student",
      requestedRole: "student",
      requestedStudentId: "X".repeat(41),
      requestedBatch: "2022",
    });
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.error.fieldErrors?.requestedStudentId).toBeTruthy();
    }
    expect((await getUserByUid("pending-complete-uid"))?.requestedStudentId).toBeNull();
    expect(sessionMocks.issueSessionCookie).not.toHaveBeenCalled();

    const good = await completeSignUpAction({
      displayName: "Google Student",
      requestedRole: "student",
      requestedStudentId: "2019-1-80-001",
      requestedBatch: "2021",
    });
    expect(good.ok).toBe(true);
    const saved = await getUserByUid("pending-complete-uid");
    expect(saved?.requestedStudentId).toBe("2019-1-80-001");
    expect(saved?.requestedBatch).toBe("2021");
    expect(saved?.requestedGraduationYear).toBe(2025);
  });
});
