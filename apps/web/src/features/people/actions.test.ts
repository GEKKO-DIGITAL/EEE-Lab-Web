// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { COLLECTIONS, optionalPhoneSchema, type Person, type User } from "@eee/schemas";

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

import { upsertUser } from "@/features/auth/users.repo";
import { updateMyProfileAction, updateMyProfileCvAction } from "@/features/people/actions";
import {
  deletePersonAction,
  savePersonAction,
  savePrivateContactAction,
  setPersonFeaturedAction,
  setPersonMentorAction,
} from "@/features/people/admin-actions";
import {
  getPersonById,
  getPrivateContact,
  listAllAlumni,
  listMentors,
  listPeopleAdmin,
  savePerson,
  toPublic,
} from "@/features/people/people.repo";
import {
  serializePublicationDrafts,
  toPublicationDrafts,
} from "@/features/people/components/profile-publications-editor";
import { canManageLinkedPerson } from "@/lib/auth/admin-profile-guard";
import { buildPersonDoc } from "@/lib/domain/person";
import { cvPathOf, mediaPathOf, putObject } from "@/lib/storage";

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
    studentId: "E181022",
    studentIdNorm: "e181022",
    batch: "2018",
    session: null,
    gender: null,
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
    contactEmails: [],
    contactPhones: [],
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
    supervisorPersonId: overrides.supervisorPersonId ?? null,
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
      gender: "female",
      links: { github: "https://github.com/nadia-eee" },
      phone: "+8801712345678",
      personalEmail: "nadia.personal@example.com",
    });

    expect(res.ok).toBe(true);
    const saved = await getPersonById("person-alumni-1");
    expect(saved?.currentPosition).toBe("Senior Engineer");
    expect(saved?.currentOrganization).toBe("DESCO");
    expect(saved?.gender).toBe("female");
    expect(saved?.links.github).toBe("https://github.com/nadia-eee");
    expect(saved?.contactEmails).toEqual(["nadia.personal@example.com"]);
    expect(saved?.contactPhones).toEqual(["+8801712345678"]);
    const contact = await getPrivateContact("person-alumni-1");
    expect(contact?.phone).toBe("+8801712345678");
    expect(contact?.personalEmail).toBe("nadia.personal@example.com");
  });

  it("lets a member pick their own research areas, ignoring unknown/hidden ones, and recounts", async () => {
    const { getDb } = await import("@/lib/db");
    const db = await getDb();
    const area = (id: string, active: boolean) =>
      db.collection(COLLECTIONS.researchAreas).set(id, {
        id,
        tenantId: "eee",
        createdAt: NOW,
        updatedAt: NOW,
        createdBy: null,
        slug: id,
        name: `Area ${id}`,
        summary: "",
        description: "",
        icon: "cpu",
        order: 0,
        active,
        headPersonId: null,
        memberCount: 0,
        paperCount: 0,
      } as never);
    await area("ra-solar", true);
    await area("ra-hidden", false);
    await savePerson(mkAlumniPerson());
    sessionState.user = mkAlumniUser();

    const res = await updateMyProfileAction({
      researchAreaIds: ["ra-solar", "ra-hidden", "ra-missing"],
    });
    expect(res.ok).toBe(true);
    const saved = await getPersonById("person-alumni-1");
    expect(saved?.researchAreaIds).toEqual(["ra-solar"]);
    expect(saved?.researchAreaNames).toEqual(["Area ra-solar"]);
    const solar = await db
      .collection<{ id: string; memberCount: number }>(COLLECTIONS.researchAreas)
      .get("ra-solar");
    expect(solar?.memberCount).toBe(1);

    await updateMyProfileAction({ researchAreaIds: [] });
    const after = await db
      .collection<{ id: string; memberCount: number }>(COLLECTIONS.researchAreas)
      .get("ra-solar");
    expect(after?.memberCount).toBe(0);
  });

  it("saves up to 3 public contact emails and phones on the person", async () => {
    await savePerson(mkAlumniPerson());
    sessionState.user = mkAlumniUser();

    const res = await updateMyProfileAction({
      contactEmails: ["nadia@gmail.com", "nadia.work@example.com", "nadia.lab@eee.green.edu.bd"],
      contactPhones: ["+8801712345678", "+8801811223344"],
    });
    expect(res.ok).toBe(true);
    const saved = await getPersonById("person-alumni-1");
    expect(saved?.contactEmails).toEqual([
      "nadia@gmail.com",
      "nadia.work@example.com",
      "nadia.lab@eee.green.edu.bd",
    ]);
    expect(saved?.contactPhones).toEqual(["+8801712345678", "+8801811223344"]);
    const contact = await getPrivateContact("person-alumni-1");
    expect(contact?.personalEmail).toBe("nadia@gmail.com");
    expect(contact?.phone).toBe("+8801712345678");

    const tooMany = await updateMyProfileAction({
      contactEmails: ["a@x.com", "b@x.com", "c@x.com", "d@x.com"],
    });
    expect(tooMany.ok).toBe(false);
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

  it("commits an uploaded person-photo, blocks another user's mediaId, removes photo, and resolves URLs", async () => {
    await savePerson(
      mkAlumniPerson({ photoPath: "https://lh3.googleusercontent.com/a/initial-google-pic" }),
    );
    sessionState.user = mkAlumniUser();

    // Seed an uncommitted uploaded photo belonging to this alumni user
    const ownMediaId = "OwnPhotoId1234567890";
    await putObject(
      mediaPathOf("person-photo", ownMediaId),
      new Uint8Array([1, 2, 3]),
      "image/webp",
      {
        uploadedBy: "alumni-uid-1",
        kind: "person-photo",
        committed: "false",
        width: "512",
        height: "512",
      },
    );

    const saved = await updateMyProfileAction({ photoMediaId: ownMediaId });
    expect(saved.ok).toBe(true);
    const updated = await getPersonById("person-alumni-1");
    expect(updated?.photoPath).toBe(mediaPathOf("person-photo", ownMediaId));
    const pub = await toPublic(updated!);
    expect(pub.photoPath).toBe(`/api/media/person-photo/${ownMediaId}`);

    // Another user's uncommitted upload cannot be claimed (IDOR)
    const otherMediaId = "OtherPhoto1234567890";
    await putObject(
      mediaPathOf("person-photo", otherMediaId),
      new Uint8Array([4, 5, 6]),
      "image/webp",
      {
        uploadedBy: "someone-else",
        kind: "person-photo",
        committed: "false",
        width: "512",
        height: "512",
      },
    );
    const idorPhoto = await updateMyProfileAction({ photoMediaId: otherMediaId });
    expect(idorPhoto.ok).toBe(false);
    if (!idorPhoto.ok) expect(idorPhoto.error.code).toBe("forbidden");

    // Removing the photo clears photoPath
    const removed = await updateMyProfileAction({ photoMediaId: null });
    expect(removed.ok).toBe(true);
    expect((await getPersonById("person-alumni-1"))?.photoPath).toBeNull();
  });

  it("commits an uploaded CV PDF, blocks another user's cvId, resolves URL, and removes CV", async () => {
    await savePerson(mkAlumniPerson());
    sessionState.user = mkAlumniUser();

    // Initially no CV is shown on public profile
    expect((await toPublic((await getPersonById("person-alumni-1"))!)).cvPath).toBeNull();

    const ownCvId = "OwnCvPdfId1234567890";
    await putObject(
      cvPathOf(ownCvId),
      new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]),
      "application/pdf",
      {
        uploadedBy: "alumni-uid-1",
        kind: "person-cv",
        committed: "false",
        fileName: "nadia-cv.pdf",
      },
    );

    const saved = await updateMyProfileAction({ cvMediaId: ownCvId });
    expect(saved.ok).toBe(true);
    const updated = await getPersonById("person-alumni-1");
    expect(updated?.cvPath).toBe(cvPathOf(ownCvId));
    expect((await toPublic(updated!)).cvPath).toBe(`/api/media/person-cv/${ownCvId}`);

    // Another user's uncommitted CV cannot be claimed (IDOR)
    const otherCvId = "OtherCvPdf1234567890";
    await putObject(
      cvPathOf(otherCvId),
      new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]),
      "application/pdf",
      {
        uploadedBy: "someone-else",
        kind: "person-cv",
        committed: "false",
        fileName: "other.pdf",
      },
    );
    const idorCv = await updateMyProfileAction({ cvMediaId: otherCvId });
    expect(idorCv.ok).toBe(false);
    if (!idorCv.ok) expect(idorCv.error.code).toBe("forbidden");

    // Removing the CV clears cvPath so download button is hidden again
    const removed = await updateMyProfileAction({ cvMediaId: null });
    expect(removed.ok).toBe(true);
    const afterRemove = await getPersonById("person-alumni-1");
    expect(afterRemove?.cvPath).toBeNull();
    expect((await toPublic(afterRemove!)).cvPath).toBeNull();
  });

  it("commits CV via updateMyProfileCvAction, blocks IDOR, and removes CV", async () => {
    await savePerson(mkAlumniPerson());
    sessionState.user = mkAlumniUser();

    const ownCvId = "OwnCvOnlyId123456789";
    await putObject(
      cvPathOf(ownCvId),
      new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]),
      "application/pdf",
      {
        uploadedBy: "alumni-uid-1",
        kind: "person-cv",
        committed: "false",
        fileName: "nadia-cv.pdf",
      },
    );

    const saved = await updateMyProfileCvAction({ cvMediaId: ownCvId });
    expect(saved.ok).toBe(true);
    if (saved.ok) expect(saved.data.cvPath).toBe(cvPathOf(ownCvId));
    expect((await getPersonById("person-alumni-1"))?.cvPath).toBe(cvPathOf(ownCvId));

    const otherCvId = "OtherCvOnly123456789";
    await putObject(
      cvPathOf(otherCvId),
      new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]),
      "application/pdf",
      {
        uploadedBy: "someone-else",
        kind: "person-cv",
        committed: "false",
        fileName: "other.pdf",
      },
    );
    const idorCv = await updateMyProfileCvAction({ cvMediaId: otherCvId });
    expect(idorCv.ok).toBe(false);
    if (!idorCv.ok) expect(idorCv.error.code).toBe("forbidden");

    const removed = await updateMyProfileCvAction({ cvMediaId: null });
    expect(removed.ok).toBe(true);
    expect((await getPersonById("person-alumni-1"))?.cvPath).toBeNull();
  });

  it("rejects updateMyProfileCvAction when the account has no linked profile", async () => {
    sessionState.user = {
      ...mkAlumniUser(),
      personId: null,
    };
    const res = await updateMyProfileCvAction({ cvMediaId: null });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("conflict");
  });
});

describe("peer admin profile isolation (Admin A vs Admin B)", () => {
  beforeEach(() => {
    resetMemoryDb();
    sessionState.user = null;
  });

  afterEach(() => {
    resetMemoryDb();
  });

  it("blocks peer and higher-ranked admin profile edits while allowing own and non-admin profiles", () => {
    expect(canManageLinkedPerson({ uid: "a", role: "admin" }, { uid: "b", role: "admin" })).toBe(
      false,
    );
    expect(canManageLinkedPerson({ uid: "b", role: "admin" }, { uid: "a", role: "admin" })).toBe(
      false,
    );
    expect(
      canManageLinkedPerson({ uid: "a", role: "superadmin" }, { uid: "b", role: "superadmin" }),
    ).toBe(false);
    expect(
      canManageLinkedPerson({ uid: "a", role: "masteradmin" }, { uid: "b", role: "masteradmin" }),
    ).toBe(false);
    expect(canManageLinkedPerson({ uid: "a", role: "admin" }, { uid: "a", role: "admin" })).toBe(
      true,
    );
    expect(canManageLinkedPerson({ uid: "a", role: "admin" }, { uid: "s", role: "student" })).toBe(
      true,
    );
    expect(canManageLinkedPerson({ uid: "a", role: "admin" }, null)).toBe(true);
  });

  it("prevents Admin A from editing, updating private contact, or deleting Admin B's profile", async () => {
    const adminA = mkAlumniUser({
      uid: "admin-a",
      email: "a@eee.edu",
      displayName: "Admin A",
      role: "admin",
      personId: "person-admin-a",
    });
    const adminB = mkAlumniUser({
      uid: "admin-b",
      email: "b@eee.edu",
      displayName: "Admin B",
      role: "admin",
      personId: "person-admin-b",
    });
    await upsertUser(adminA);
    await upsertUser(adminB);
    await savePerson(
      mkAlumniPerson({
        id: "person-admin-a",
        slug: "admin-a",
        type: "teacher",
        firstName: "Admin",
        lastName: "A",
        fullName: "Admin A",
        userUid: "admin-a",
      }),
    );
    await savePerson(
      mkAlumniPerson({
        id: "person-admin-b",
        slug: "admin-b",
        type: "teacher",
        firstName: "Admin",
        lastName: "B",
        fullName: "Admin B",
        userUid: "admin-b",
      }),
    );

    sessionState.user = adminA;

    const teacherPayload = {
      type: "teacher" as const,
      firstName: "Admin",
      lastName: "B",
      studentId: "",
      contactEmails: [] as string[],
      contactPhones: [] as string[],
      visibility: "public" as const,
      rank: 10,
      researchAreaIds: [] as string[],
      interests: [] as string[],
      links: {},
    };

    const editB = await savePersonAction({
      id: "person-admin-b",
      data: { ...teacherPayload, firstName: "Hacked" },
    });
    expect(editB.ok).toBe(false);
    if (!editB.ok) expect(editB.error.code).toBe("forbidden");
    expect((await getPersonById("person-admin-b"))?.firstName).toBe("Admin");

    const contactB = await savePrivateContactAction({
      id: "person-admin-b",
      data: { phone: "+8801712345678", personalEmail: "hacked@example.com" },
    });
    expect(contactB.ok).toBe(false);
    if (!contactB.ok) expect(contactB.error.code).toBe("forbidden");

    const deleteB = await deletePersonAction({ id: "person-admin-b" });
    expect(deleteB.ok).toBe(false);
    if (!deleteB.ok) expect(deleteB.error.code).toBe("forbidden");
    expect(await getPersonById("person-admin-b")).not.toBeNull();

    // Admin A CAN still edit their own profile
    const editOwn = await savePersonAction({
      id: "person-admin-a",
      data: {
        ...teacherPayload,
        firstName: "Admin",
        lastName: "A",
        headline: "Joint Director",
      },
    });
    expect(editOwn.ok).toBe(true);
    expect((await getPersonById("person-admin-a"))?.headline).toBe("Joint Director");
  });

  it("lets leaders and teachers edit academic profile sections and landing message in their own portal", async () => {
    const leader = mkAlumniUser({
      uid: "leader-1",
      role: "admin",
      personId: "person-leader-1",
    });
    await upsertUser(leader);
    await savePerson(
      mkAlumniPerson({
        id: "person-leader-1",
        slug: "prof-azadi",
        type: "teacher",
        leadershipGroup: "advisory",
        firstName: "Mohammad",
        lastName: "Azadi",
        fullName: "Mohammad Azadi",
        userUid: "leader-1",
      }),
    );

    sessionState.user = leader;

    const res = await updateMyProfileAction({
      headline: "Vice-Chancellor, IIUC",
      bio: "Academic leader and researcher.",
      message: "Welcome to MRSL.",
      teachingExpertise: ["Power Systems", "Control Engineering"],
      researchPublications: [
        {
          title: "First-principles study of double perovskites",
          year: 2025,
          type: "journal",
          venue: "Journal of Materials Science",
          doi: "10.1000/example",
          authors: ["M. A. Azadi", "M. Z. Hasan"],
          abstract: "DFT investigation of structural and optical properties.",
          tags: ["DFT", "Perovskites"],
          url: "https://doi.org/10.1000/example",
        },
      ],
      projectsAndAwards: ["Best Researcher Award 2024"],
      books: ["Fundamentals of Materials Simulation"],
      otherInfo: "Fellow, IEB",
      interests: ["Materials modeling"],
    });
    expect(res.ok).toBe(true);

    const saved = await getPersonById("person-leader-1");
    expect(saved).not.toBeNull();
    const pub = await toPublic(saved!);
    expect(pub.message).toBe("Welcome to MRSL.");
    expect(pub.teachingExpertise).toEqual(["Power Systems", "Control Engineering"]);
    expect(pub.researchPublications).toEqual([
      {
        title: "First-principles study of double perovskites",
        year: 2025,
        type: "journal",
        quartile: null,
        isiQuartile: null,
        venue: "Journal of Materials Science",
        doi: "10.1000/example",
        authors: ["M. A. Azadi", "M. Z. Hasan"],
        abstract: "DFT investigation of structural and optical properties.",
        tags: ["DFT", "Perovskites"],
        url: "https://doi.org/10.1000/example",
        mrslAffiliated: false,
      },
    ]);
    expect(pub.projectsAndAwards).toEqual(["Best Researcher Award 2024"]);
    expect(pub.books).toEqual(["Fundamentals of Materials Simulation"]);
    expect(pub.otherInfo).toBe("Fellow, IEB");
  });

  it("ignores academic-only fields and landing message when edited by a non-academic student/alumni", async () => {
    const alumni = mkAlumniUser();
    await upsertUser(alumni);
    await savePerson(mkAlumniPerson());
    sessionState.user = alumni;

    const res = await updateMyProfileAction({
      headline: "Engineer",
      message: "Should be ignored",
      teachingExpertise: ["Should be ignored"],
      researchPublications: [{ title: "Ignored", year: 2025, type: "journal" }],
      projectsAndAwards: ["Should be ignored"],
      books: ["Should be ignored"],
      otherInfo: "Should be ignored",
    });
    expect(res.ok).toBe(true);

    const saved = await getPersonById("person-alumni-1");
    expect(saved?.message).toBeNull();
    expect(saved?.teachingExpertise).toEqual([]);
    expect(saved?.researchPublications).toEqual([]);
    expect(saved?.projectsAndAwards).toEqual([]);
    expect(saved?.books).toEqual([]);
    expect(saved?.otherInfo).toBeUndefined();
  });

  it("preserves existing academic fields and otherInfo when omitted in buildPersonDoc", () => {
    const existing = mkAlumniPerson({
      id: "person-acad-1",
      type: "teacher",
      teachingExpertise: ["VLSI Design"],
      researchPublications: [
        {
          title: "Saved Paper",
          year: 2025,
          type: "journal",
          venue: "IEEE Access",
          doi: "10.1109/test",
          authors: ["A. Author"],
          abstract: "",
          tags: ["VLSI"],
          url: "https://example.com/paper",
        },
      ],
      projectsAndAwards: ["Grant 2025"],
      books: ["Book 2024"],
      otherInfo: "Fellow, IEB",
    });

    const updated = buildPersonDoc(
      {
        type: "staff",
        firstName: existing.firstName,
        lastName: existing.lastName,
        studentId: "",
        researchAreaIds: [],
        interests: [],
        contactEmails: [],
        contactPhones: [],
        visibility: "public",
        rank: 100,
        leadershipGroup: null,
        labRole: null,
      },
      { now: NOW, by: "admin-1", researchAreaNames: [], existing },
    );

    expect(updated.teachingExpertise).toEqual(["VLSI Design"]);
    expect(updated.researchPublications).toHaveLength(1);
    expect(updated.projectsAndAwards).toEqual(["Grant 2025"]);
    expect(updated.books).toEqual(["Book 2024"]);
    expect(updated.otherInfo).toBe("Fellow, IEB");
  });

  it("sanitizes unknown publication types and unsafe URLs in toPublic", async () => {
    const raw = mkAlumniPerson({
      id: "person-pub-raw",
      type: "teacher",
      researchPublications: [
        {
          title: "Legacy Paper",
          year: 2024,
          type: "unknown-type" as never,
          venue: "Some Venue",
          doi: "https://doi.org/10.1000/abc",
          authors: "Alice, Bob" as never,
          abstract: "Summary",
          tags: ["DFT"],
          url: "javascript:alert(1)",
        },
      ],
    });

    const pub = await toPublic(raw);
    expect(pub.researchPublications).toEqual([
      {
        title: "Legacy Paper",
        year: 2024,
        type: "other",
        quartile: null,
        isiQuartile: null,
        venue: "Some Venue",
        doi: "https://doi.org/10.1000/abc",
        authors: ["Alice", "Bob"],
        abstract: "Summary",
        tags: ["DFT"],
        url: "",
        mrslAffiliated: false,
      },
    ]);
  });

  it("validates 40-char tag limit and assigns stable draft ids in ProfilePublicationsEditor helpers", () => {
    const drafts = toPublicationDrafts([
      {
        title: "Paper One",
        year: 2025,
        type: "journal",
        venue: "",
        doi: "",
        authors: ["M. A. Azadi"],
        abstract: "",
        tags: ["DFT"],
        url: "",
        mrslAffiliated: false,
      },
    ]);
    expect(drafts[0]?.id).toBeTruthy();

    const tooLongTag = "x".repeat(41);
    const bad = serializePublicationDrafts([{ ...drafts[0]!, tags: `DFT, ${tooLongTag}` }]);
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error).toContain("40 characters");
  });
});

describe("setPersonFeaturedAction (homepage spotlight toggle)", () => {
  beforeEach(() => {
    resetMemoryDb();
    sessionState.user = null;
  });

  afterEach(() => {
    resetMemoryDb();
  });

  it("allows admins to toggle homepage highlight for alumni and blocks teacher profiles", async () => {
    const admin = mkAlumniUser({
      uid: "admin-spot",
      email: "admin@eee.edu",
      displayName: "Admin",
      role: "admin",
      personId: null,
    });
    await upsertUser(admin);
    await savePerson(mkAlumniPerson({ id: "alumni-spot", slug: "alumni-spot", featured: false }));
    await savePerson(
      mkAlumniPerson({
        id: "teacher-spot",
        slug: "teacher-spot",
        type: "teacher",
        featured: false,
      }),
    );

    sessionState.user = admin;

    const on = await setPersonFeaturedAction({ id: "alumni-spot", featured: true });
    expect(on.ok).toBe(true);
    expect((await getPersonById("alumni-spot"))?.featured).toBe(true);

    const off = await setPersonFeaturedAction({ id: "alumni-spot", featured: false });
    expect(off.ok).toBe(true);
    expect((await getPersonById("alumni-spot"))?.featured).toBe(false);

    const blockedTeacher = await setPersonFeaturedAction({ id: "teacher-spot", featured: true });
    expect(blockedTeacher.ok).toBe(false);
    if (!blockedTeacher.ok) expect(blockedTeacher.error.code).toBe("conflict");
  });

  it("allows unlimited highlighted alumni and students without auto-unhighlighting older ones", async () => {
    const admin = mkAlumniUser({
      uid: "admin-cap",
      email: "admin-cap@eee.edu",
      displayName: "Admin",
      role: "admin",
      personId: null,
    });
    await upsertUser(admin);
    for (let i = 1; i <= 6; i++) {
      await savePerson(
        mkAlumniPerson({
          id: `alumni-${i}`,
          slug: `alumni-${i}`,
          firstName: "Alumni",
          lastName: `${i}`,
          fullName: `Alumni ${i}`,
          featured: i <= 5,
          featuredAt: i <= 5 ? `2026-12-10T10:0${i}:00.000Z` : null,
        }),
      );
      await savePerson(
        mkAlumniPerson({
          id: `student-${i}`,
          slug: `student-${i}`,
          type: "student",
          firstName: "Student",
          lastName: `${i}`,
          fullName: `Student ${i}`,
          featured: i <= 5,
          featuredAt: i <= 5 ? `2026-12-10T10:0${i}:00.000Z` : null,
        }),
      );
    }

    sessionState.user = admin;

    const alumniRes = await setPersonFeaturedAction({ id: "alumni-6", featured: true });
    expect(alumniRes.ok).toBe(true);
    if (alumniRes.ok) expect(alumniRes.data.featured).toBe(true);

    const studentRes = await setPersonFeaturedAction({ id: "student-6", featured: true });
    expect(studentRes.ok).toBe(true);
    if (studentRes.ok) expect(studentRes.data.featured).toBe(true);

    // All 6 alumni and all 6 students remain highlighted (no cap)
    for (let i = 1; i <= 6; i++) {
      expect((await getPersonById(`alumni-${i}`))?.featured).toBe(true);
      expect((await getPersonById(`student-${i}`))?.featured).toBe(true);
    }
  });
});

describe("setPersonMentorAction (Mentor category assignment)", () => {
  beforeEach(() => {
    resetMemoryDb();
    sessionState.user = null;
  });

  afterEach(() => {
    resetMemoryDb();
  });

  it("moves an alumnus between Alumni and Mentors, clears alumni spotlight highlight, and blocks non-alumni", async () => {
    const admin = mkAlumniUser({
      uid: "admin-mentor",
      email: "admin-mentor@eee.edu",
      displayName: "Admin",
      role: "admin",
      personId: null,
    });
    await upsertUser(admin);
    await savePerson(
      mkAlumniPerson({
        id: "alumni-m1",
        slug: "alumni-m1",
        fullName: "Raihan Chowdhury",
        featured: true,
        featuredAt: NOW,
      }),
    );
    await savePerson(
      mkAlumniPerson({
        id: "student-m1",
        slug: "student-m1",
        type: "student",
      }),
    );

    sessionState.user = admin;

    // Assign as Mentor -> leaves Alumni list, enters Mentors list, clears Alumni highlight
    const assigned = await setPersonMentorAction({ id: "alumni-m1", mentor: true });
    expect(assigned.ok).toBe(true);
    const afterAssign = await getPersonById("alumni-m1");
    expect(afterAssign?.mentor).toBe(true);
    expect(afterAssign?.featured).toBe(false);
    expect((await listMentors()).map((m) => m.id)).toContain("alumni-m1");
    expect((await listAllAlumni()).map((a) => a.id)).not.toContain("alumni-m1");
    expect((await listPeopleAdmin({ type: "mentor", limit: 20 })).items.map((p) => p.id)).toContain(
      "alumni-m1",
    );
    expect(
      (await listPeopleAdmin({ type: "alumni", limit: 20 })).items.map((p) => p.id),
    ).not.toContain("alumni-m1");

    // Non-alumni cannot be assigned as Mentor
    const blockedStudent = await setPersonMentorAction({ id: "student-m1", mentor: true });
    expect(blockedStudent.ok).toBe(false);
    if (!blockedStudent.ok) expect(blockedStudent.error.code).toBe("conflict");

    // Removing Mentor status returns them to Alumni
    const removed = await setPersonMentorAction({ id: "alumni-m1", mentor: false });
    expect(removed.ok).toBe(true);
    expect((await listMentors()).map((m) => m.id)).not.toContain("alumni-m1");
    expect((await listAllAlumni()).map((a) => a.id)).toContain("alumni-m1");
    expect(
      (await listPeopleAdmin({ type: "mentor", limit: 20 })).items.map((p) => p.id),
    ).not.toContain("alumni-m1");
    expect((await listPeopleAdmin({ type: "alumni", limit: 20 })).items.map((p) => p.id)).toContain(
      "alumni-m1",
    );
  });

  it("allows highlighting more than 5 mentors without evicting existing mentor or alumni highlights", async () => {
    const admin = mkAlumniUser({
      uid: "admin-mcap",
      email: "admin-mcap@eee.edu",
      displayName: "Admin",
      role: "admin",
      personId: null,
    });
    await upsertUser(admin);
    await savePerson(
      mkAlumniPerson({
        id: "regular-alumni-1",
        slug: "regular-alumni-1",
        fullName: "Regular Alumnus",
        featured: true,
        featuredAt: "2026-12-10T08:00:00.000Z",
        mentor: false,
      }),
    );
    for (let i = 1; i <= 6; i++) {
      await savePerson(
        mkAlumniPerson({
          id: `mentor-${i}`,
          slug: `mentor-${i}`,
          firstName: "Mentor",
          lastName: `${i}`,
          fullName: `Mentor ${i}`,
          mentor: true,
          featured: i <= 5,
          featuredAt: i <= 5 ? `2026-12-10T10:0${i}:00.000Z` : null,
        }),
      );
    }

    sessionState.user = admin;

    const res = await setPersonFeaturedAction({ id: "mentor-6", featured: true });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.data.featured).toBe(true);

    expect((await getPersonById("regular-alumni-1"))?.featured).toBe(true);
    for (let i = 1; i <= 6; i++) {
      expect((await getPersonById(`mentor-${i}`))?.featured).toBe(true);
    }
  });
});
