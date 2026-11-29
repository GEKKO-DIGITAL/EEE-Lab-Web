// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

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
    studentId: "ET221099",
    studentIdNorm: "et221099",
    batch: "2022",
    session: "2022-23",
    graduationYear: null,
    designation: null,
    currentPosition: null,
    currentOrganization: null,
    researchAreaIds: [],
    researchAreaNames: [],
    interests: [],
    headline: null,
    bio: null,
    photoPath: null,
    links: {},
    publicEmail: null,
    paperCount: 0,
    projectCount: 0,
    visibility: "public",
    userUid: null,
    rank: 100,
    searchTokens: ["existing", "student"],
    createdAt: NOW,
    updatedAt: NOW,
    createdBy: "admin-1",
    ...overrides,
  };
}

describe("signUpInput & approveRegistrationAction graduationYear flow", () => {
  beforeEach(() => {
    resetMemoryDb();
    sessionState.user = mkUser({ uid: "admin-1", role: "admin" });
  });

  it("accepts signUpInput without client-supplied graduationYear and rejects out-of-range overrides", () => {
    const backendDerived = signUpInput.safeParse({
      displayName: "Tanvir Ahmed",
      requestedRole: "student",
      requestedStudentId: "C221022",
      requestedBatch: "2022",
    });
    expect(backendDerived.success).toBe(true);

    const explicitOk = signUpInput.safeParse({
      displayName: "Tanvir Ahmed",
      requestedRole: "student",
      requestedStudentId: "C221022",
      requestedBatch: "2022",
      requestedGraduationYear: "2026",
    });
    expect(explicitOk.success).toBe(true);
    if (explicitOk.success) expect(explicitOk.data.requestedGraduationYear).toBe(2026);

    const outOfRange = signUpInput.safeParse({
      displayName: "Tanvir Ahmed",
      requestedRole: "student",
      requestedStudentId: "C221022",
      requestedBatch: "2022",
      requestedGraduationYear: 1920,
    });
    expect(outOfRange.success).toBe(false);
  });

  it("derives graduationYear on the backend from IIUC Student ID when not explicitly stored", async () => {
    const applicant = mkUser({
      uid: "pending-id-derived",
      email: "derived.student@example.com",
      displayName: "Farhan Kabir",
      role: "pending",
      status: "pending",
      requestedRole: "student",
      requestedStudentId: "C241322",
      requestedBatch: "58th",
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
      requestedStudentId: "ET231045",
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
      requestedStudentId: "C221088",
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
      requestedStudentId: "ET221099",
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
