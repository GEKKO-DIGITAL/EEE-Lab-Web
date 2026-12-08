// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { optionalPhoneSchema, type Person, type User } from "@eee/schemas";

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

import { updateMyProfileAction } from "@/features/people/actions";
import { getPersonById, getPrivateContact, savePerson } from "@/features/people/people.repo";

const NOW = "2026-12-09T00:00:00.000Z";

function resetMemoryDb() {
  globalThis.__eeeMemoryDb = undefined;
  globalThis.__eeeMemorySeeded = undefined;
}

function mkAlumniUser(overrides: Partial<User> = {}): User {
  return {
    uid: "alumni-uid-1",
    tenantId: "eee",
    email: "alumni@example.com",
    emailVerified: true,
    displayName: "Nadia Rahman",
    photoURL: null,
    role: "alumni",
    status: "active",
    personId: "person-alumni-1",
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
    approvedBy: "admin-1",
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function mkAlumniPerson(overrides: Partial<Person> = {}): Person {
  return {
    id: "person-alumni-1",
    tenantId: "eee",
    slug: "nadia-rahman",
    type: "alumni",
    firstName: "Nadia",
    lastName: "Rahman",
    fullName: "Nadia Rahman",
    firstNameLower: "nadia",
    lastNameLower: "rahman",
    fullNameLower: "nadia rahman",
    sortName: "rahman nadia",
    studentId: "C181022",
    studentIdNorm: "C181022",
    batch: "2018",
    session: null,
    graduationYear: 2022,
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
    paperCount: 0,
    projectCount: 0,
    visibility: "public",
    userUid: "alumni-uid-1",
    rank: 100,
    leadershipGroup: null,
    labRole: null,
    staffId: null,
    supervisorKey: null,
    thesisTeam: null,
    country: null,
    claimEmails: [],
    searchTokens: ["nadia", "rahman"],
    createdAt: NOW,
    updatedAt: NOW,
    createdBy: null,
    ...overrides,
  };
}

describe("optionalPhoneSchema", () => {
  it("accepts empty and valid local/international phone formats", () => {
    for (const valid of [
      "",
      "+8801632311601",
      "+880 1712-345678",
      "(031) 123-4567",
      "01712345678",
    ]) {
      expect(optionalPhoneSchema.safeParse(valid).success, valid).toBe(true);
    }
  });

  it("rejects non-phone strings, too-short, and too-long numbers", () => {
    for (const bad of ["abc", "12345", "phone@test.com", "++8801234567", "1234567890123456"]) {
      expect(optionalPhoneSchema.safeParse(bad).success, bad).toBe(false);
    }
  });
});

describe("updateMyProfileAction", () => {
  beforeEach(() => {
    resetMemoryDb();
    sessionState.user = null;
  });

  afterEach(() => {
    resetMemoryDb();
  });

  it("updates alumni position, organization, links, and valid private contact", async () => {
    await savePerson(mkAlumniPerson());
    sessionState.user = mkAlumniUser();

    const res = await updateMyProfileAction({
      headline: "Power Electronics Engineer",
      bio: "Working on grid-forming inverters.",
      interests: ["Power electronics", "Microgrids"],
      currentPosition: "Senior Engineer",
      currentOrganization: "DESCO",
      links: { github: "https://github.com/nadia-eee" },
      phone: "+8801712345678",
      personalEmail: "nadia.personal@example.com",
    });

    expect(res.ok).toBe(true);
    const saved = await getPersonById("person-alumni-1");
    expect(saved?.currentPosition).toBe("Senior Engineer");
    expect(saved?.currentOrganization).toBe("DESCO");
    expect(saved?.links.github).toBe("https://github.com/nadia-eee");
    const contact = await getPrivateContact("person-alumni-1");
    expect(contact?.phone).toBe("+8801712345678");
    expect(contact?.personalEmail).toBe("nadia.personal@example.com");
  });

  it("rejects invalid phone and email with fieldErrors without writing to DB", async () => {
    await savePerson(mkAlumniPerson());
    sessionState.user = mkAlumniUser();

    const badPhone = await updateMyProfileAction({
      headline: "Engineer",
      phone: "not-a-phone",
      personalEmail: "nadia@example.com",
    });
    expect(badPhone.ok).toBe(false);
    if (!badPhone.ok) {
      expect(badPhone.error.fieldErrors?.phone).toBeTruthy();
    }
    expect((await getPersonById("person-alumni-1"))?.headline).toBeNull();

    const badEmail = await updateMyProfileAction({
      headline: "Engineer",
      phone: "+8801712345678",
      personalEmail: "not-an-email",
    });
    expect(badEmail.ok).toBe(false);
    if (!badEmail.ok) {
      expect(badEmail.error.fieldErrors?.personalEmail).toBeTruthy();
    }
  });

  it("blocks IDOR when user is not the linked owner and blocks unlinked accounts", async () => {
    await savePerson(mkAlumniPerson({ userUid: "someone-else" }));
    sessionState.user = mkAlumniUser();

    const idor = await updateMyProfileAction({ headline: "Hijacked" });
    expect(idor.ok).toBe(false);
    if (!idor.ok) expect(idor.error.code).toBe("forbidden");

    sessionState.user = mkAlumniUser({ personId: null });
    const unlinked = await updateMyProfileAction({ headline: "No profile" });
    expect(unlinked.ok).toBe(false);
    if (!unlinked.ok) expect(unlinked.error.code).toBe("conflict");
  });
});
