import { beforeEach, describe, expect, it, vi } from "vitest";

import type { User } from "@eee/schemas";

import { AppError } from "@/lib/errors/app-error";

const getCurrentUser = vi.fn<() => Promise<User | null>>();
vi.mock("./session", () => ({ getCurrentUser: () => getCurrentUser() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

import {
  assertPermission,
  requireMember,
  requirePermission,
  requireRole,
  requireUser,
} from "./guards";

const base: User = {
  uid: "u1",
  tenantId: "eee",
  email: "x@example.com",
  emailVerified: true,
  displayName: "X",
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
  sessionVersion: 0,
  lastLoginAt: null,
  approvedAt: null,
  approvedBy: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return "ok";
  } catch (e) {
    return AppError.is(e) ? e.code : "other";
  }
};

describe("auth guards", () => {
  beforeEach(() => getCurrentUser.mockReset());

  it("rejects anonymous callers with 'unauthenticated'", async () => {
    getCurrentUser.mockResolvedValue(null);
    expect(await code(requireUser())).toBe("unauthenticated");
    expect(await code(requirePermission("inbox:view"))).toBe("unauthenticated");
  });

  it("blocks suspended accounts everywhere", async () => {
    getCurrentUser.mockResolvedValue({ ...base, status: "suspended" });
    expect(await code(requireUser())).toBe("suspended");
    expect(await code(requireRole("student"))).toBe("suspended");
  });

  it("holds pending applicants at the member gate", async () => {
    getCurrentUser.mockResolvedValue({ ...base, role: "pending", status: "pending" });
    expect(await code(requireUser())).toBe("ok");
    expect(await code(requireMember())).toBe("pending-approval");
  });

  it("enforces the role ladder and permission matrix", async () => {
    getCurrentUser.mockResolvedValue({ ...base, role: "teacher" });
    expect(await code(requireRole("student"))).toBe("ok");
    expect(await code(requireRole("admin"))).toBe("forbidden");
    expect(await code(requirePermission("news:draft"))).toBe("ok");
    expect(await code(requirePermission("accounts:view"))).toBe("forbidden");

    getCurrentUser.mockResolvedValue({ ...base, role: "admin" });
    expect(await code(requirePermission("registrations:review"))).toBe("ok");
    expect(await code(requirePermission("data:export"))).toBe("forbidden");

    getCurrentUser.mockResolvedValue({ ...base, role: "masteradmin" });
    expect(await code(requirePermission("data:export"))).toBe("ok");
  });

  it("assertPermission is a pure check on an already-loaded user", () => {
    expect(() => assertPermission({ ...base, role: "superadmin" }, "settings:edit")).not.toThrow();
    expect(() => assertPermission({ ...base, role: "admin" }, "settings:edit")).toThrow(AppError);
  });
});
