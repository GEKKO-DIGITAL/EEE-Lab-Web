// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { signUpInput, type Person, type User } from "@eee/schemas";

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
import { getPersonById, savePerson } from "@/features/people/people.repo";
import { approveRegistrationAction } from "@/features/registrations/actions";

const NOW = "2026-11-29T12:00:00.000Z";

function resetMemoryDb() {
  globalThis.__eeeMemoryDb = undefined;
  globalThis.__eeeMemorySeeded = undefined;
}

function mkUser(overrides: Partial<User> = {}): User {
  return {
    uid: "u-test",
    tenantId: "eee",
    email: "test@example.com",
    emailVerified: true,
    displayName: "Test User",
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
    id: "p-existing",
    tenantId: "eee",
    slug: "existing-student",
    type: "student",
    firstName: "Existing",
    lastName: "Student",
    fullName: "Existing Student",
    firstNameLower: "existing",
    lastNameLower: "student",
    fullNameLower: "existing student",
    sortName: "student existing",
    studentId: "E221099",
    studentIdNorm: "E221099",
    batch: "2022",
    session: "2022-23",
    gender: null,
    graduationYear: null,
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
    searchTokens: ["existing", "student"],
    createdAt: NOW,
    updatedAt: NOW,
    createdBy: "admin-1",
    ...overrides,
  };
}

describe("signUpInput & approveRegistrationAction graduationYear flow", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(NOW));
    resetMemoryDb();
    sessionState.user = mkUser({ uid: "admin-1", role: "admin" });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("accepts signUpInput without graduationYear and strips client-supplied requestedGraduationYear", () => {
    const parsed = signUpInput.safeParse({
      displayName: "Tanvir Ahmed",
      requestedRole: "student",
      requestedStudentId: "E221022",
      requestedBatch: "2022",
      requestedGraduationYear: 2099,
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect("requestedGraduationYear" in parsed.data).toBe(false);
    }
  });

  it("blocks approving a student with a past derived graduationYear (e.g. 2021 batch -> 2025) unless overridden or approved as Alumni", async () => {
    const applicant = mkUser({
      uid: "pending-2021-student",
      email: "batch2021@example.com",
      displayName: "Kamrul Hasan",
      role: "pending",
      status: "pending",
      requestedRole: "student",
      requestedStudentId: "E211042",
      requestedBatch: "2021",
      requestedGraduationYear: 2025,
      approvedAt: null,
    });
    await upsertUser(applicant);

    // 1. Direct approval as student with derived year 2025 (< 2026) is blocked.
    const blockedRes = await approveRegistrationAction({
      uid: applicant.uid,
      role: "student",
      link: { mode: "create" },
    });
    expect(blockedRes.ok).toBe(false);
    if (!blockedRes.ok) {
      expect(blockedRes.error.code).toBe("validation");
      expect(blockedRes.error.fieldErrors?.graduationYear).toContain("2025");
    }
    expect((await getUserByUid(applicant.uid))?.status).toBe("pending");

    // 2. Linking an existing profile whose graduationYear is also in the past is blocked.
    const pastPerson = mkPerson({ id: "p-past-2025", graduationYear: 2025 });
    await savePerson(pastPerson);
    const blockedLink = await approveRegistrationAction({
      uid: applicant.uid,
      role: "student",
      link: { mode: "existing", personId: pastPerson.id },
    });
    expect(blockedLink.ok).toBe(false);
    if (!blockedLink.ok) expect(blockedLink.error.code).toBe("validation");
    expect((await getPersonById(pastPerson.id))?.userUid).toBeNull();

    // 3. Approving as Alumni with past graduationYear (2025) succeeds.
    const alumniRes = await approveRegistrationAction({
      uid: applicant.uid,
      role: "alumni",
      graduationYear: 2025,
      link: { mode: "create" },
    });
    expect(alumniRes.ok).toBe(true);
    if (!alumniRes.ok || !alumniRes.data.personId) throw new Error("expected personId");
    const createdAlumni = await getPersonById(alumniRes.data.personId);
    expect(createdAlumni?.type).toBe("alumni");
    expect(createdAlumni?.graduationYear).toBe(2025);
  });

  it("derives graduationYear on the backend from Batch when not explicitly stored", async () => {
    const applicant = mkUser({
      uid: "pending-id-derived",
      email: "derived.student@example.com",
      displayName: "Farhan Kabir",
      role: "pending",
      status: "pending",
      requestedRole: "student",
      requestedStudentId: "E241322",
      requestedBatch: "2024",
      requestedGraduationYear: null,
      approvedAt: null,
    });
    await upsertUser(applicant);

    const res = await approveRegistrationAction({
      uid: applicant.uid,
      role: "student",
      link: { mode: "create" },
    });
    expect(res.ok).toBe(true);
    if (!res.ok || !res.data.personId) throw new Error("expected approved personId");

    const person = await getPersonById(res.data.personId);
    expect(person?.type).toBe("student");
    expect(person?.studentId).toBe("E241322");
    expect(person?.graduationYear).toBe(2028);
  });

  it("persists requestedGraduationYear onto newly created student profiles", async () => {
    const applicant = mkUser({
      uid: "pending-new-student",
      email: "new.student@example.com",
      displayName: "Nadia Rahman",
      role: "pending",
      status: "pending",
      requestedRole: "student",
      requestedStudentId: "E231045",
      requestedBatch: "2023",
      requestedGraduationYear: 2027,
      approvedAt: null,
    });
    await upsertUser(applicant);

    const res = await approveRegistrationAction({
      uid: applicant.uid,
      role: "student",
      link: { mode: "create" },
    });
    expect(res.ok).toBe(true);
    if (!res.ok || !res.data.personId) throw new Error("expected approved personId");

    const person = await getPersonById(res.data.personId);
    expect(person?.type).toBe("student");
    expect(person?.graduationYear).toBe(2027);

    const updatedUser = await getUserByUid(applicant.uid);
    expect(updatedUser?.role).toBe("student");
    expect(updatedUser?.status).toBe("active");
  });

  it("supports admin graduationYear override when approving", async () => {
    const applicant = mkUser({
      uid: "pending-override",
      email: "override@example.com",
      displayName: "Samiul Islam",
      role: "pending",
      status: "pending",
      requestedRole: "student",
      requestedStudentId: "E221088",
      requestedBatch: "2022",
      requestedGraduationYear: 2026,
      approvedAt: null,
    });
    await upsertUser(applicant);

    const res = await approveRegistrationAction({
      uid: applicant.uid,
      role: "student",
      graduationYear: 2027,
      link: { mode: "create" },
    });
    expect(res.ok).toBe(true);
    if (!res.ok || !res.data.personId) throw new Error("expected personId");

    const person = await getPersonById(res.data.personId);
    expect(person?.graduationYear).toBe(2027);
  });

  it("backfills graduationYear when linking an existing profile whose graduationYear is null", async () => {
    const existing = mkPerson({ id: "p-null-grad", graduationYear: null });
    await savePerson(existing);

    const applicant = mkUser({
      uid: "pending-link",
      email: "link@example.com",
      displayName: "Existing Student",
      role: "pending",
      status: "pending",
      requestedRole: "student",
      requestedStudentId: "E221099",
      requestedBatch: "2022",
      requestedGraduationYear: 2026,
      approvedAt: null,
    });
    await upsertUser(applicant);

    const res = await approveRegistrationAction({
      uid: applicant.uid,
      role: "student",
      link: { mode: "existing", personId: existing.id },
    });
    expect(res.ok).toBe(true);

    const updatedPerson = await getPersonById(existing.id);
    expect(updatedPerson?.userUid).toBe(applicant.uid);
    expect(updatedPerson?.graduationYear).toBe(2026);
  });

  it("blocks non-admin users from approving registrations", async () => {
    sessionState.user = mkUser({ uid: "student-1", role: "student" });
    const res = await approveRegistrationAction({
      uid: "pending-0",
      role: "student",
      link: { mode: "none" },
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("forbidden");
  });
});
