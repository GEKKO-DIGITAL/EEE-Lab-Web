// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Person, User } from "@eee/schemas";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache: <T extends (...args: never[]) => unknown>(fn: T) => fn,
}));

const sessionState: { user: User | null } = { user: null };

vi.mock("@/lib/auth/session", () => ({
  getCurrentUser: vi.fn(async () => sessionState.user),
}));

vi.mock("@/lib/auth/guards", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    requestMeta: vi.fn(async () => ({})),
  };
});

import { getUserByUid, upsertUser } from "@/features/auth/users.repo";
import { savePerson } from "@/features/people/people.repo";
import {
  changeRoleAction,
  linkAccountPersonAction,
  revokeSessionsAction,
  setAccountStatusAction,
} from "@/features/accounts/actions";

function resetMemoryDb() {
  globalThis.__eeeMemoryDb = undefined;
  globalThis.__eeeMemorySeeded = undefined;
}

const NOW = "2026-12-10T00:00:00.000Z";

function mkUser(overrides: Partial<User> & { uid: string; email: string }): User {
  return {
    tenantId: "eee",
    emailVerified: true,
    displayName: overrides.uid,
    photoURL: null,
    role: "admin",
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
    lastLoginAt: NOW,
    approvedAt: NOW,
    approvedBy: "setup",
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function mkPerson(overrides: Partial<Person> & { id: string; slug: string }): Person {
  return {
    tenantId: "eee",
    createdAt: NOW,
    updatedAt: NOW,
    createdBy: "setup",
    type: "teacher",
    firstName: "Lab",
    lastName: "Director",
    fullName: "Lab Director",
    firstNameLower: "lab",
    lastNameLower: "director",
    fullNameLower: "lab director",
    sortName: "director lab",
    studentId: null,
    studentIdNorm: null,
    batch: null,
    session: null,
    gender: null,
    graduationYear: null,
    designation: "Joint Director, MRSL",
    currentPosition: null,
    currentOrganization: null,
    researchAreaIds: [],
    researchAreaNames: [],
    interests: [],
    headline: null,
    bio: null,
    message: null,
    photoPath: null,
    links: {},
    publicEmail: null,
    contactEmails: [],
    contactPhones: [],
    claimEmails: [],
    paperCount: 0,
    projectCount: 0,
    visibility: "public",
    userUid: null,
    rank: 1,
    leadershipGroup: "joint-director",
    labRole: null,
    staffId: null,
    supervisorKey: null,
    supervisorPersonId: null,
    thesisTeam: null,
    country: null,
    searchTokens: [],
    ...overrides,
  };
}

describe("peer admin account isolation (Joint Director A vs Joint Director B)", () => {
  beforeEach(() => {
    resetMemoryDb();
    sessionState.user = null;
  });

  afterEach(() => {
    sessionState.user = null;
  });

  it("blocks one admin from modifying, unlinking, suspending, or revoking sessions of a peer admin", async () => {
    const zahid = mkUser({
      uid: "uid-zahid",
      email: "zahid@iiuc.ac.bd",
      displayName: "Dr. Md. Zahid Hasan",
      role: "admin",
      personId: "mrsl-dr-md-zahid-hasan",
    });
    const rashed = mkUser({
      uid: "uid-rashed",
      email: "rasheduzzaman@iiuc.ac.bd",
      displayName: "Md. Rasheduzzaman",
      role: "admin",
      personId: "mrsl-md-rasheduzzaman",
    });
    const student = mkUser({
      uid: "uid-student",
      email: "student@iiuc.ac.bd",
      displayName: "Test Student",
      role: "student",
    });

    await Promise.all([
      upsertUser(zahid),
      upsertUser(rashed),
      upsertUser(student),
      savePerson(
        mkPerson({
          id: "mrsl-dr-md-zahid-hasan",
          slug: "dr-md-zahid-hasan",
          fullName: "Dr. Md. Zahid Hasan",
          userUid: zahid.uid,
        }),
      ),
      savePerson(
        mkPerson({
          id: "mrsl-md-rasheduzzaman",
          slug: "md-rasheduzzaman",
          fullName: "Md. Rasheduzzaman",
          userUid: rashed.uid,
        }),
      ),
    ]);

    sessionState.user = zahid;

    // Peer admin account operations are all blocked.
    expect((await changeRoleAction({ uid: rashed.uid, role: "student" })).ok).toBe(false);
    expect((await setAccountStatusAction({ uid: rashed.uid, status: "suspended" })).ok).toBe(false);
    expect((await linkAccountPersonAction({ uid: rashed.uid, personId: null })).ok).toBe(false);
    expect((await revokeSessionsAction({ uid: rashed.uid })).ok).toBe(false);

    // Peer admin's sessionVersion and link stay untouched.
    const rashedAfter = await getUserByUid(rashed.uid);
    expect(rashedAfter?.role).toBe("admin");
    expect(rashedAfter?.status).toBe("active");
    expect(rashedAfter?.personId).toBe("mrsl-md-rasheduzzaman");
    expect(rashedAfter?.sessionVersion).toBe(1);

    // Admin retains full control over lower-ranked member accounts.
    const revokeStudent = await revokeSessionsAction({ uid: student.uid });
    expect(revokeStudent.ok).toBe(true);
    expect((await getUserByUid(student.uid))?.sessionVersion).toBe(2);
  });
});
