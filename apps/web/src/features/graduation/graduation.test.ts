// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type Person, type User } from "@eee/schemas";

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

import { changeRoleAction } from "@/features/accounts/actions";
import { getUserByUid, upsertUser } from "@/features/auth/users.repo";
import {
  approveGraduationRequestAction,
  rejectGraduationRequestAction,
  runAlumniTransitionNowAction,
  submitGraduationExtendAction,
  submitGraduationUpgradeAction,
} from "@/features/graduation/actions";
import {
  getGraduationRequest,
  listGraduationRequestsPage,
} from "@/features/graduation/graduation.repo";
import { previewAlumniTransition, runAlumniTransitionPass } from "@/features/graduation/transition";
import { savePersonAction } from "@/features/people/admin-actions";
import { getPersonById, savePerson, toPublic } from "@/features/people/people.repo";

const NOW = "2026-11-29T12:00:00.000Z";
const CURRENT_YEAR = 2026;

function resetMemoryDb() {
  globalThis.__eeeMemoryDb = undefined;
  globalThis.__eeeMemorySeeded = undefined;
}

function mkUser(overrides: Partial<User> = {}): User {
  return {
    uid: "u-default",
    tenantId: "eee",
    email: "u@example.com",
    emailVerified: true,
    displayName: "Default User",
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
    lastLoginAt: NOW,
    approvedAt: NOW,
    approvedBy: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function mkPerson(overrides: Partial<Person> = {}): Person {
  return {
    id: "p-grad-test",
    tenantId: "eee",
    slug: "grad-test-student",
    type: "student",
    firstName: "Tariq",
    lastName: "Hasan",
    fullName: "Tariq Hasan",
    firstNameLower: "tariq",
    lastNameLower: "hasan",
    fullNameLower: "tariq hasan",
    sortName: "hasan tariq",
    studentId: "E221042",
    studentIdNorm: "e221042",
    batch: "2022",
    session: "2022-23",
    gender: null,
    graduationYear: CURRENT_YEAR,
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
    userUid: "u-student-test",
    rank: 100,
    leadershipGroup: null,
    labRole: null,
    staffId: null,
    supervisorKey: null,
    supervisorPersonId: null,
    thesisTeam: null,
    country: null,
    claimEmails: [],
    searchTokens: ["tariq", "hasan"],
    createdAt: NOW,
    updatedAt: NOW,
    createdBy: "admin-1",
    ...overrides,
  };
}

describe("graduation request workflow & security guards", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(NOW));
    resetMemoryDb();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("blocks premature students, non-students, mass-assigned payloads, and oversized extensions", async () => {
    const juniorPerson = mkPerson({
      id: "p-junior",
      slug: "junior-student",
      studentId: "E241099",
      studentIdNorm: "e241099",
      batch: String(CURRENT_YEAR - 1),
      graduationYear: CURRENT_YEAR + 2,
      userUid: "u-junior",
    });
    const juniorUser = mkUser({
      uid: "u-junior",
      role: "student",
      personId: juniorPerson.id,
    });
    await savePerson(juniorPerson);
    await upsertUser(juniorUser);
    sessionState.user = juniorUser;

    // Premature student cannot submit upgrade or extend
    const premature = await submitGraduationUpgradeAction({
      finalSemester: `Spring ${CURRENT_YEAR}`,
      thesisTitle: "Premature Thesis Attempt",
      supervisorName: "Dr. Rahman",
      declarationConfirmed: true,
    });
    expect(premature.ok).toBe(false);
    if (!premature.ok) expect(premature.error.code).toBe("conflict");

    // Non-student (alumni) cannot submit student graduation requests
    sessionState.user = mkUser({ uid: "u-alumni", role: "alumni", personId: juniorPerson.id });
    const asAlumni = await submitGraduationExtendAction({
      requestedGraduationYear: CURRENT_YEAR + 1,
      reason: "Attempting student action while already alumni.",
    });
    expect(asAlumni.ok).toBe(false);
    if (!asAlumni.ok) expect(asAlumni.error.code).toBe("conflict");

    // Eligible senior with mass-assigned fields is rejected by strict schema
    const seniorPerson = mkPerson({
      id: "p-senior-sec",
      slug: "senior-sec",
      studentId: "E221088",
      studentIdNorm: "e221088",
      graduationYear: CURRENT_YEAR,
      userUid: "u-senior-sec",
    });
    const seniorUser = mkUser({ uid: "u-senior-sec", role: "student", personId: seniorPerson.id });
    await savePerson(seniorPerson);
    await upsertUser(seniorUser);
    sessionState.user = seniorUser;

    const massAssign = await submitGraduationUpgradeAction({
      finalSemester: `Spring ${CURRENT_YEAR}`,
      thesisTitle: "Power System Protection Relay",
      supervisorName: "Dr. Karim",
      declarationConfirmed: true,
      personId: "p-victim",
      status: "approved",
    });
    expect(massAssign.ok).toBe(false);
    if (!massAssign.ok) expect(massAssign.error.code).toBe("validation");

    // Extension beyond +3 years is rejected
    const tooFar = await submitGraduationExtendAction({
      requestedGraduationYear: CURRENT_YEAR + 10,
      reason: "Trying to extend ten years into the future.",
    });
    expect(tooFar.ok).toBe(false);
    if (!tooFar.ok) expect(tooFar.error.code).toBe("validation");
  });

  it("completes early upgrade flow end-to-end, syncs role/sessionVersion, and prevents double approval", async () => {
    const person = mkPerson({
      id: "p-upgrade",
      slug: "upgrade-student",
      studentId: "E221022",
      studentIdNorm: "e221022",
      graduationYear: CURRENT_YEAR,
      userUid: "u-upgrade",
    });
    const student = mkUser({
      uid: "u-upgrade",
      role: "student",
      personId: person.id,
      sessionVersion: 2,
    });
    const admin = mkUser({ uid: "u-admin-rev", role: "admin" });
    await savePerson(person);
    await upsertUser(student);
    await upsertUser(admin);

    sessionState.user = student;
    const submitRes = await submitGraduationUpgradeAction({
      finalSemester: `Spring ${CURRENT_YEAR}`,
      thesisTitle: "High-Efficiency Buck-Boost Converter for Microgrids",
      supervisorName: "Dr. M. A. Salam",
      currentPosition: "Junior Electrical Engineer",
      currentOrganization: "DESCO",
      declarationConfirmed: true,
    });
    expect(submitRes.ok).toBe(true);

    // Public DTO never exposes graduation request metadata
    const publicDto = await toPublic((await getPersonById(person.id))!);
    expect("graduationRequest" in publicDto).toBe(false);
    expect("thesisTitle" in publicDto).toBe(false);

    // Duplicate submission while pending is blocked
    const dup = await submitGraduationUpgradeAction({
      finalSemester: `Spring ${CURRENT_YEAR}`,
      thesisTitle: "Duplicate Attempt Title",
      supervisorName: "Dr. M. A. Salam",
      declarationConfirmed: true,
    });
    expect(dup.ok).toBe(false);

    // Student cannot approve their own request
    const selfApprove = await approveGraduationRequestAction({ personId: person.id });
    expect(selfApprove.ok).toBe(false);
    if (!selfApprove.ok) expect(selfApprove.error.code).toBe("forbidden");

    // Admin approves
    sessionState.user = admin;
    const approveRes = await approveGraduationRequestAction({
      personId: person.id,
      reviewNote: "Confirmed with supervisor.",
    });
    expect(approveRes.ok).toBe(true);

    const updatedPerson = await getPersonById(person.id);
    expect(updatedPerson?.type).toBe("alumni");
    expect(updatedPerson?.currentPosition).toBe("Junior Electrical Engineer");
    expect(updatedPerson?.currentOrganization).toBe("DESCO");

    const updatedUser = await getUserByUid(student.uid);
    expect(updatedUser?.role).toBe("alumni");
    expect(updatedUser?.sessionVersion).toBe(3);

    const savedReq = await getGraduationRequest(person.id);
    expect(savedReq?.status).toBe("approved");

    // Double approval is cleanly blocked
    const doubleApprove = await approveGraduationRequestAction({ personId: person.id });
    expect(doubleApprove.ok).toBe(false);
    if (!doubleApprove.ok) expect(doubleApprove.error.code).toBe("conflict");
  });

  it("blocks post-rejection extension re-submission while allowing extension approval to bump graduationYear", async () => {
    const person = mkPerson({
      id: "p-extend",
      slug: "extend-student",
      studentId: "E221077",
      studentIdNorm: "e221077",
      graduationYear: CURRENT_YEAR,
      userUid: "u-extend",
    });
    const student = mkUser({ uid: "u-extend", role: "student", personId: person.id });
    const admin = mkUser({ uid: "u-admin-ext", role: "admin" });
    await savePerson(person);
    await upsertUser(student);
    await upsertUser(admin);

    sessionState.user = student;
    const ext1 = await submitGraduationExtendAction({
      requestedGraduationYear: CURRENT_YEAR + 1,
      reason: "Medical leave during Fall semester; finishing remaining credits next spring.",
    });
    expect(ext1.ok).toBe(true);

    sessionState.user = admin;
    const rej = await rejectGraduationRequestAction({
      personId: person.id,
      reviewNote: "Submit official semester registration to department office.",
    });
    expect(rej.ok).toBe(true);

    // Student CANNOT re-submit another extension for the same graduationYear
    sessionState.user = student;
    const ext2 = await submitGraduationExtendAction({
      requestedGraduationYear: CURRENT_YEAR + 2,
      reason: "Attempting to re-submit extension to reset pause window.",
    });
    expect(ext2.ok).toBe(false);
    if (!ext2.ok) expect(ext2.error.code).toBe("conflict");

    // Approve flow on another student updates graduationYear cleanly
    const person2 = mkPerson({
      id: "p-extend-ok",
      slug: "extend-ok-student",
      studentId: "E221078",
      studentIdNorm: "e221078",
      graduationYear: CURRENT_YEAR,
      userUid: "u-extend-ok",
    });
    const student2 = mkUser({ uid: "u-extend-ok", role: "student", personId: person2.id });
    await savePerson(person2);
    await upsertUser(student2);

    sessionState.user = student2;
    expect(
      (
        await submitGraduationExtendAction({
          requestedGraduationYear: CURRENT_YEAR + 1,
          reason: "Thesis hardware fabrication delayed to next semester.",
        })
      ).ok,
    ).toBe(true);

    sessionState.user = admin;
    expect((await approveGraduationRequestAction({ personId: person2.id })).ok).toBe(true);
    expect((await getPersonById(person2.id))?.graduationYear).toBe(CURRENT_YEAR + 1);
    expect((await getPersonById(person2.id))?.type).toBe("student");
  });

  it("enforces masteradmin-only manual transition, honors 60-day extension pause, never demotes staff, and is idempotent", async () => {
    // Non-masteradmin roles (including superadmin!) are forbidden from runAlumniTransitionNowAction
    for (const role of ["student", "admin", "superadmin"] as const) {
      sessionState.user = mkUser({ uid: `u-role-${role}`, role });
      const res = await runAlumniTransitionNowAction();
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.code).toBe("forbidden");
    }

    // Create a staff-linked student record (edge case: must NEVER demote staff role)
    const staffStudent = mkPerson({
      id: "p-staff-linked",
      slug: "staff-linked-grad",
      studentId: "E201011",
      studentIdNorm: "e201011",
      batch: "2020",
      graduationYear: 2024,
      userUid: "u-staff-linked",
    });
    const staffUser = mkUser({
      uid: "u-staff-linked",
      role: "teacher",
      personId: staffStudent.id,
      sessionVersion: 4,
    });
    await savePerson(staffStudent);
    await upsertUser(staffUser);

    // Create an overdue student with a pending extension within the fixed 60-day window (Jan 15, 2027)
    const pausedPerson = mkPerson({
      id: "p-paused-ext",
      slug: "paused-ext-student",
      studentId: "E221055",
      studentIdNorm: "e221055",
      batch: "2022",
      graduationYear: 2026,
      userUid: "u-paused-ext",
    });
    const pausedUser = mkUser({ uid: "u-paused-ext", role: "student", personId: pausedPerson.id });
    await savePerson(pausedPerson);
    await upsertUser(pausedUser);

    sessionState.user = pausedUser;
    expect(
      (
        await submitGraduationExtendAction({
          requestedGraduationYear: 2027,
          reason: "Completing final capstone project in Spring 2027.",
        })
      ).ok,
    ).toBe(true);

    // Run transition pass on Jan 15, 2027 (within 60 days of Jan 1, 2027)
    const master = mkUser({ uid: "u-master", role: "masteradmin" });
    const jan15_2027 = new Date("2027-01-15T06:00:00.000Z");
    const preview = await previewAlumniTransition(jan15_2027);
    expect(preview.pausedCount).toBe(1);
    expect(preview.eligibleCount).toBeGreaterThan(0);

    const pass1 = await runAlumniTransitionPass(master, jan15_2027);
    expect(pass1.transitionedPeople).toBe(preview.eligibleCount);
    expect(pass1.pausedExtensions).toBe(1);

    // Paused student remains student during 60-day window
    expect((await getPersonById(pausedPerson.id))?.type).toBe("student");
    // Staff account was NOT demoted from teacher
    expect((await getUserByUid(staffUser.uid))?.role).toBe("teacher");
    expect((await getUserByUid(staffUser.uid))?.sessionVersion).toBe(4);

    // Second run at same timestamp is 100% idempotent
    const pass2 = await runAlumniTransitionPass(master, jan15_2027);
    expect(pass2.transitionedPeople).toBe(0);
    expect(pass2.pausedExtensions).toBe(1);

    // After fixed 60-day backstop (March 5, 2027), paused student transitions automatically & request auto-closes
    const mar05_2027 = new Date("2027-03-05T06:00:00.000Z");
    const pass3 = await runAlumniTransitionPass(master, mar05_2027);
    expect(pass3.transitionedPeople).toBe(1);
    expect(pass3.closedRequests).toBe(1);
    expect((await getPersonById(pausedPerson.id))?.type).toBe("alumni");
    expect((await getUserByUid(pausedUser.uid))?.role).toBe("alumni");
    expect((await getGraduationRequest(pausedPerson.id))?.status).toBe("auto_completed");

    // Masteradmin Server Action succeeds end-to-end
    sessionState.user = master;
    const actionRes = await runAlumniTransitionNowAction();
    expect(actionRes.ok).toBe(true);
  });

  it("blocks reverting Alumni -> Student with a past graduationYear and keeps people.type <-> users.role in sync", async () => {
    const admin = mkUser({ uid: "u-admin-sync", role: "admin" });
    const person = mkPerson({
      id: "p-sync-test",
      slug: "sync-test-person",
      type: "alumni",
      studentId: "E201099",
      studentIdNorm: "e201099",
      batch: "2020",
      graduationYear: CURRENT_YEAR - 1,
      userUid: "u-sync-test",
    });
    const linked = mkUser({
      uid: "u-sync-test",
      role: "alumni",
      personId: person.id,
      sessionVersion: 1,
    });
    await upsertUser(admin);
    await savePerson(person);
    await upsertUser(linked);
    sessionState.user = admin;

    // 1. People Edit blocks reverting to Student with a past graduationYear
    const badRevert = await savePersonAction({
      id: person.id,
      data: {
        type: "student",
        firstName: person.firstName,
        lastName: person.lastName,
        studentId: person.studentId ?? "",
        batch: person.batch ?? "",
        session: person.session ?? "",
        graduationYear: CURRENT_YEAR - 1,
        researchAreaIds: [],
        interests: [],
        visibility: "public",
        rank: 100,
      },
    });
    expect(badRevert.ok).toBe(false);
    if (!badRevert.ok) expect(badRevert.error.fieldErrors?.graduationYear).toBeTruthy();

    // 2. Accounts changeRoleAction also blocks reverting to Student with a past graduationYear
    const badRoleRevert = await changeRoleAction({ uid: linked.uid, role: "student" });
    expect(badRoleRevert.ok).toBe(false);
    if (!badRoleRevert.ok) expect(badRoleRevert.error.code).toBe("conflict");

    // 3. Reverting with a valid current/future graduationYear succeeds AND syncs users.role -> student
    const goodRevert = await savePersonAction({
      id: person.id,
      data: {
        type: "student",
        firstName: person.firstName,
        lastName: person.lastName,
        studentId: person.studentId ?? "",
        batch: person.batch ?? "",
        session: person.session ?? "",
        graduationYear: CURRENT_YEAR + 1,
        researchAreaIds: [],
        interests: [],
        visibility: "public",
        rank: 100,
      },
    });
    expect(goodRevert.ok).toBe(true);
    expect((await getPersonById(person.id))?.type).toBe("student");
    expect((await getUserByUid(linked.uid))?.role).toBe("student");
    expect((await getUserByUid(linked.uid))?.sessionVersion).toBe(2);

    // 4. Switching back to Alumni via changeRoleAction also syncs people.type -> alumni
    const toAlumni = await changeRoleAction({ uid: linked.uid, role: "alumni" });
    expect(toAlumni.ok).toBe(true);
    expect((await getPersonById(person.id))?.type).toBe("alumni");
    expect((await getUserByUid(linked.uid))?.role).toBe("alumni");
  });

  it("allows editing unrelated fields on a student who already has a past graduationYear", async () => {
    const admin = mkUser({ uid: "u-admin-bio", role: "admin" });
    const pausedOverdue = mkPerson({
      id: "p-paused-bio",
      slug: "paused-bio-student",
      type: "student",
      studentId: "E211088",
      studentIdNorm: "e211088",
      batch: "2021",
      graduationYear: CURRENT_YEAR - 1,
      userUid: null,
    });
    await upsertUser(admin);
    await savePerson(pausedOverdue);
    sessionState.user = admin;

    // Editing bio without changing type or graduationYear must succeed.
    const bioEdit = await savePersonAction({
      id: pausedOverdue.id,
      data: {
        type: "student",
        firstName: pausedOverdue.firstName,
        lastName: pausedOverdue.lastName,
        studentId: pausedOverdue.studentId ?? "",
        batch: pausedOverdue.batch ?? "",
        session: pausedOverdue.session ?? "",
        graduationYear: CURRENT_YEAR - 1,
        headline: "Updated capstone headline",
        bio: "Fixed typo while extension is pending.",
        researchAreaIds: [],
        interests: [],
        visibility: "public",
        rank: 100,
      },
    });
    expect(bioEdit.ok).toBe(true);
    expect((await getPersonById(pausedOverdue.id))?.headline).toBe("Updated capstone headline");

    // Changing graduationYear to another past year is still blocked.
    const badYearChange = await savePersonAction({
      id: pausedOverdue.id,
      data: {
        type: "student",
        firstName: pausedOverdue.firstName,
        lastName: pausedOverdue.lastName,
        studentId: pausedOverdue.studentId ?? "",
        batch: pausedOverdue.batch ?? "",
        session: pausedOverdue.session ?? "",
        graduationYear: CURRENT_YEAR - 2,
        researchAreaIds: [],
        interests: [],
        visibility: "public",
        rank: 100,
      },
    });
    expect(badYearChange.ok).toBe(false);
    if (!badYearChange.ok) expect(badYearChange.error.fieldErrors?.graduationYear).toBeTruthy();
  });

  it("cursor-paginates graduation requests strictly by status without dropping older pending rows", async () => {
    const admin = mkUser({ uid: "u-admin-page", role: "admin" });
    await upsertUser(admin);

    // Create 3 pending and 2 approved requests; verify status filter & cursor pagination.
    for (let i = 1; i <= 5; i++) {
      const p = mkPerson({
        id: `p-page-${i}`,
        slug: `page-student-${i}`,
        studentId: `E22120${i}`,
        studentIdNorm: `e22120${i}`,
        graduationYear: CURRENT_YEAR,
        userUid: `u-page-${i}`,
      });
      const u = mkUser({ uid: `u-page-${i}`, role: "student", personId: p.id });
      await savePerson(p);
      await upsertUser(u);
      sessionState.user = u;
      vi.setSystemTime(new Date(Date.parse(NOW) + i * 60_000));
      const sub = await submitGraduationExtendAction({
        requestedGraduationYear: CURRENT_YEAR + 1,
        reason: `Extension reason number ${i} for thesis defense.`,
      });
      expect(sub.ok).toBe(true);
      if (i <= 2) {
        sessionState.user = admin;
        const dec = await approveGraduationRequestAction({ personId: p.id });
        expect(dec.ok).toBe(true);
      }
    }

    const page1 = await listGraduationRequestsPage({ status: "pending", limit: 2 });
    expect(page1.items.map((r) => r.personId)).toEqual(["p-page-3", "p-page-4"]);
    expect(page1.nextCursor).toBeTruthy();

    const page2 = await listGraduationRequestsPage({
      status: "pending",
      limit: 2,
      cursor: page1.nextCursor,
    });
    expect(page2.items.map((r) => r.personId)).toEqual(["p-page-5"]);
    expect(page2.nextCursor).toBeNull();

    const reviewed = await listGraduationRequestsPage({ status: "reviewed", limit: 10 });
    expect(reviewed.items.map((r) => r.personId)).toEqual(["p-page-2", "p-page-1"]);
  });

  it("rate-limits graduation request submissions at 5 per 10 minutes", async () => {
    const person = mkPerson({
      id: "p-rl",
      slug: "rl-student",
      studentId: "E221066",
      studentIdNorm: "e221066",
      graduationYear: CURRENT_YEAR,
      userUid: "u-rl-spam",
    });
    const user = mkUser({ uid: "u-rl-spam", role: "student", personId: person.id });
    await savePerson(person);
    await upsertUser(user);
    sessionState.user = user;

    // 5 invalid attempts consume the 5-token bucket; 6th hits rate-limited
    for (let i = 0; i < 5; i++) {
      const r = await submitGraduationExtendAction({
        requestedGraduationYear: CURRENT_YEAR + 1,
        reason: "short",
      });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.code).toBe("validation");
    }
    const sixth = await submitGraduationExtendAction({
      requestedGraduationYear: CURRENT_YEAR + 1,
      reason: "Valid reason that arrives after exceeding rate limit.",
    });
    expect(sixth.ok).toBe(false);
    if (!sixth.ok) expect(sixth.error.code).toBe("rate-limited");
  });
});
