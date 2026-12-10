import type { GraduationRequest, Person, User } from "@eee/schemas";
import { describe, expect, it, vi } from "vitest";

import { runGraduatedStudentsTransition, type GraduationTransitionDeps } from "./graduation";

const NOW_ISO = "2027-01-15T06:00:00.000Z";

function mkPerson(id: string, overrides: Partial<Person> = {}): Person {
  return {
    id,
    tenantId: "eee",
    slug: `person-${id}`,
    type: "student",
    firstName: "Student",
    lastName: id,
    fullName: `Student ${id}`,
    firstNameLower: "student",
    lastNameLower: id,
    fullNameLower: `student ${id}`,
    sortName: `${id} student`,
    studentId: `E220${id}`,
    studentIdNorm: `e220${id}`,
    batch: "2022",
    session: "2022-23",
    gender: null,
    graduationYear: 2026,
    designation: null,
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
    paperCount: 0,
    projectCount: 0,
    visibility: "public",
    userUid: null,
    rank: 100,
    leadershipGroup: null,
    labRole: null,
    staffId: null,
    supervisorKey: null,
    supervisorPersonId: null,
    thesisTeam: null,
    country: null,
    claimEmails: [],
    searchTokens: ["student"],
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
    createdBy: null,
    ...overrides,
  };
}

function mkUser(uid: string, role: User["role"], personId: string): User {
  return {
    uid,
    tenantId: "eee",
    email: `${uid}@example.com`,
    emailVerified: true,
    displayName: uid,
    photoURL: null,
    role,
    status: "active",
    personId,
    providers: ["password"],
    requestedRole: null,
    requestedStudentId: null,
    requestedBatch: null,
    requestedGraduationYear: null,
    note: null,
    proof: null,
    sessionVersion: 0,
    lastLoginAt: NOW_ISO,
    approvedAt: NOW_ISO,
    approvedBy: null,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  };
}

function mkRequest(
  personId: string,
  kind: GraduationRequest["kind"],
  status: GraduationRequest["status"],
): GraduationRequest {
  return {
    id: personId,
    tenantId: "eee",
    personId,
    personSlug: `person-${personId}`,
    personName: `Student ${personId}`,
    studentId: `E220${personId}`,
    batch: "2022",
    currentGraduationYear: 2026,
    userUid: `u-${personId}`,
    kind,
    status,
    finalSemester: kind === "upgrade" ? "Spring 2026" : null,
    thesisTitle: kind === "upgrade" ? "Microgrid Protection" : null,
    supervisorName: kind === "upgrade" ? "Dr. Rahman" : null,
    currentPosition: null,
    currentOrganization: null,
    declarationConfirmed: kind === "upgrade",
    requestedGraduationYear: kind === "extend" ? 2027 : null,
    reason: kind === "extend" ? "Completing thesis defense in Spring 2027." : null,
    reviewedBy: null,
    reviewedAt: null,
    reviewNote: null,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  };
}

describe("runGraduatedStudentsTransition", () => {
  it("transitions overdue students, pauses active extensions, protects staff roles, and isolates Auth failures", async () => {
    const pRegular = mkPerson("001", { userUid: "u-001" });
    const pDirOnly = mkPerson("002", { userUid: null });
    const pStaff = mkPerson("003", { userUid: "u-003" });
    const pPaused = mkPerson("004", { userUid: "u-004" });
    const pOpenUpgrade = mkPerson("005", { userUid: "u-005" });
    const pBrokenAuth = mkPerson("006", { userUid: "u-006" });

    const allPages = [
      [pRegular, pDirOnly, pStaff, pPaused],
      [pOpenUpgrade, pBrokenAuth],
    ];
    const users = new Map<string, User>([
      ["u-001", mkUser("u-001", "student", "001")],
      ["u-003", mkUser("u-003", "teacher", "003")],
      ["u-004", mkUser("u-004", "student", "004")],
      ["u-005", mkUser("u-005", "student", "005")],
      ["u-006", mkUser("u-006", "student", "006")],
    ]);
    const requests = new Map<string, GraduationRequest>([
      ["004", mkRequest("004", "extend", "pending")],
      ["005", mkRequest("005", "upgrade", "pending")],
    ]);

    const applied: Array<{
      personId: string;
      closePendingRequest: { existingNote: string | null } | null;
      promoteUserUid: string | null;
    }> = [];
    const syncedUids: string[] = [];

    const deps: GraduationTransitionDeps = {
      fetchOverduePage: vi.fn(async (_year, cursor) => {
        const idx = typeof cursor === "number" ? cursor : 0;
        const page = allPages[idx] ?? [];
        return { people: page, nextCursor: idx + 1, hasMore: idx + 1 < allPages.length };
      }),
      fetchRequests: vi.fn(async (ids) => {
        const m = new Map<string, GraduationRequest>();
        for (const id of ids) {
          const r = requests.get(id);
          if (r) m.set(id, r);
        }
        return m;
      }),
      fetchUsers: vi.fn(async (uids) => {
        const m = new Map<string, User>();
        for (const uid of uids) {
          const u = users.get(uid);
          if (u) m.set(uid, u);
        }
        return m;
      }),
      applyTransitions: vi.fn(async (updates) => {
        applied.push(...updates);
      }),
      syncAuthForAlumni: vi.fn(async ({ uid }) => {
        if (uid === "u-006") throw new Error("auth/user-not-found");
        syncedUids.push(uid);
      }),
    };

    const summary = await runGraduatedStudentsTransition(deps, new Date(NOW_ISO));

    expect(summary).toEqual({
      currentYear: 2027,
      transitionedPeople: 5, // 001, 002, 003, 005, 006 (004 paused!)
      transitionedAccounts: 3, // u-001, u-005, u-006 (002 has no uid, u-003 is teacher!)
      pausedExtensions: 1,
      closedRequests: 1, // 005 pending upgrade auto-closed
      skippedAuthSync: 1, // u-006 Auth error isolated without aborting batch
      retriedAuthSync: 0,
      droppedAuthSync: 0,
    });

    expect(applied.map((u) => u.personId)).toEqual(["001", "002", "003", "005", "006"]);
    expect(applied.find((u) => u.personId === "003")?.promoteUserUid).toBeNull();
    expect(applied.find((u) => u.personId === "005")?.closePendingRequest).not.toBeNull();
    expect(syncedUids).toEqual(["u-001", "u-005"]);
  });

  it("retries previously failed Auth claim syncs on the next cron run and clears the retry flag", async () => {
    const cleared: string[] = [];
    const synced: string[] = [];
    const deps: GraduationTransitionDeps = {
      fetchPendingAuthSyncUsers: vi.fn(async () => ({
        users: [
          {
            uid: "u-retry-1",
            tenantId: "eee",
            status: "active" as const,
            role: "alumni" as const,
            personId: "p-retry-1",
          },
        ],
        nextCursor: null,
        hasMore: false,
      })),
      clearAuthSyncPending: vi.fn(async (uid) => {
        cleared.push(uid);
      }),
      fetchOverduePage: vi.fn(async () => ({ people: [], nextCursor: null, hasMore: false })),
      fetchRequests: vi.fn(async () => new Map()),
      fetchUsers: vi.fn(async () => new Map()),
      applyTransitions: vi.fn(async () => undefined),
      syncAuthForAlumni: vi.fn(async ({ uid }) => {
        synced.push(uid);
      }),
    };

    const summary = await runGraduatedStudentsTransition(deps, new Date(NOW_ISO));
    expect(summary.retriedAuthSync).toBe(1);
    expect(summary.skippedAuthSync).toBe(0);
    expect(synced).toEqual(["u-retry-1"]);
    expect(cleared).toEqual(["u-retry-1"]);
  });

  it("pages through the whole retry queue so permanently failing users cannot starve the rest", async () => {
    const mkPending = (uid: string, role: User["role"] = "alumni", personId = `p-${uid}`) => ({
      uid,
      tenantId: "eee",
      status: "active" as const,
      role,
      personId: role === "alumni" || personId ? personId : null,
    });
    const pages = [
      [mkPending("u-fail"), mkPending("u-gone")],
      [mkPending("u-ok"), mkPending("u-teacher", "teacher"), mkPending("u-nolink", "alumni", "")],
    ];
    const cleared: string[] = [];
    const synced: string[] = [];
    const deps: GraduationTransitionDeps = {
      fetchPendingAuthSyncUsers: vi.fn(async (_limit, cursor) => {
        const idx = typeof cursor === "number" ? cursor : 0;
        return {
          users: pages[idx] ?? [],
          nextCursor: idx + 1,
          hasMore: idx + 1 < pages.length,
        };
      }),
      clearAuthSyncPending: vi.fn(async (uid) => {
        cleared.push(uid);
      }),
      fetchOverduePage: vi.fn(async () => ({ people: [], nextCursor: null, hasMore: false })),
      fetchRequests: vi.fn(async () => new Map()),
      fetchUsers: vi.fn(async () => new Map()),
      applyTransitions: vi.fn(async () => undefined),
      syncAuthForAlumni: vi.fn(async ({ uid }) => {
        if (uid === "u-fail") throw new Error("auth/internal-error");
        if (uid === "u-gone")
          throw Object.assign(new Error("gone"), { code: "auth/user-not-found" });
        synced.push(uid);
      }),
    };

    const summary = await runGraduatedStudentsTransition(deps, new Date(NOW_ISO));

    expect(synced).toEqual(["u-ok"]);
    // transient failure keeps its flag; vanished account, role-changed and unlinked users are dropped
    expect(cleared.sort()).toEqual(["u-gone", "u-nolink", "u-ok", "u-teacher"]);
    expect(summary.retriedAuthSync).toBe(1);
    expect(summary.skippedAuthSync).toBe(1);
    expect(summary.droppedAuthSync).toBe(3);
    expect(deps.fetchPendingAuthSyncUsers).toHaveBeenCalledTimes(2);
  });

  it("auto-transitions a paused extension student once the fixed 60-day deadline passes", async () => {
    const pPaused = mkPerson("004", { userUid: "u-004", graduationYear: 2026 });
    const deps: GraduationTransitionDeps = {
      fetchOverduePage: vi.fn(async () => ({
        people: [pPaused],
        nextCursor: null,
        hasMore: false,
      })),
      fetchRequests: vi.fn(async () => new Map([["004", mkRequest("004", "extend", "pending")]])),
      fetchUsers: vi.fn(async () => new Map([["u-004", mkUser("u-004", "student", "004")]])),
      applyTransitions: vi.fn(async () => undefined),
      syncAuthForAlumni: vi.fn(async () => undefined),
    };

    const afterBackstop = new Date("2027-03-05T06:00:00.000Z");
    const summary = await runGraduatedStudentsTransition(deps, afterBackstop);
    expect(summary.transitionedPeople).toBe(1);
    expect(summary.transitionedAccounts).toBe(1);
    expect(summary.closedRequests).toBe(1);
    expect(summary.pausedExtensions).toBe(0);
  });
});
