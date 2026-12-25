// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { COLLECTIONS, type Paper, type Person, type ResearchArea, type User } from "@eee/schemas";

vi.mock("server-only", () => ({}));

const NOW = "2026-08-01T00:00:00.000Z";

let currentActor: User | null = null;
const revalidatedPaths: string[] = [];
const revalidatedTags: string[] = [];

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn((p: string) => {
    revalidatedPaths.push(p);
  }),
  revalidateTag: vi.fn((t: string) => {
    revalidatedTags.push(t);
  }),
  unstable_cache: <T extends (...args: never[]) => unknown>(fn: T) => fn,
}));

vi.mock("@/lib/auth/session", () => ({
  getCurrentUser: vi.fn(async () => currentActor),
}));

vi.mock("@/lib/auth/guards", async (orig) => {
  const actual = await orig<Record<string, unknown>>();
  return {
    ...actual,
    requestMeta: vi.fn(async () => ({ ip: "127.0.0.1", userAgent: "vitest" })),
  };
});

vi.mock("@/features/notifications/emit", () => ({
  emitDirectToPeople: vi.fn(async () => undefined),
}));

import { getDb } from "@/lib/db";
import type { Db } from "@/lib/db/types";

import {
  approvePaperAction,
  deletePaperAction,
  savePaperAction,
  togglePaperOnMyProfileAction,
} from "./actions";

function resetMemoryDb() {
  globalThis.__eeeMemoryDb = undefined;
  globalThis.__eeeMemorySeeded = undefined;
}

function mkUser(overrides: Partial<User> = {}): User {
  return {
    uid: "admin-1",
    tenantId: "eee",
    email: "admin@eee.edu",
    emailVerified: true,
    displayName: "Admin User",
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
    approvedBy: "master-1",
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function mkPerson(id: string, slug: string, fullName: string): Person {
  const [firstName = "First", lastName = "Last"] = fullName.split(" ");
  return {
    id,
    tenantId: "eee",
    slug,
    type: "teacher",
    firstName,
    lastName,
    fullName,
    firstNameLower: firstName.toLowerCase(),
    lastNameLower: lastName.toLowerCase(),
    fullNameLower: fullName.toLowerCase(),
    sortName: `${lastName.toLowerCase()} ${firstName.toLowerCase()}`,
    studentId: null,
    studentIdNorm: null,
    batch: null,
    session: null,
    gender: null,
    graduationYear: null,
    designation: "Professor",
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
    rank: 10,
    leadershipGroup: null,
    labRole: null,
    staffId: null,
    supervisorKey: null,
    supervisorPersonId: null,
    thesisTeam: null,
    country: null,
    claimEmails: [],
    searchTokens: [firstName.toLowerCase(), lastName.toLowerCase()],
    createdAt: NOW,
    updatedAt: NOW,
    createdBy: null,
  };
}

function mkArea(id: string, slug: string, name: string): ResearchArea {
  return {
    id,
    tenantId: "eee",
    slug,
    name,
    summary: "Desc",
    description: null,
    headPersonId: null,
    headName: null,
    coverPath: null,
    icon: "atom",
    memberCount: 0,
    paperCount: 0,
    projectCount: 0,
    order: 1,
    active: true,
    createdAt: NOW,
    updatedAt: NOW,
    createdBy: null,
  };
}

describe("admin papers actions", () => {
  let db: Db;

  beforeEach(async () => {
    resetMemoryDb();
    db = await getDb();
    currentActor = mkUser({ role: "admin" });
    revalidatedPaths.length = 0;
    revalidatedTags.length = 0;
    await db.collection<Person>(COLLECTIONS.people).set("p-1", mkPerson("p-1", "dr-a", "Dr A"));
    await db.collection<Person>(COLLECTIONS.people).set("p-2", mkPerson("p-2", "dr-b", "Dr B"));
    await db
      .collection<ResearchArea>(COLLECTIONS.researchAreas)
      .set("area-1", mkArea("area-1", "materials", "Materials"));
  });

  afterEach(() => {
    resetMemoryDb();
  });

  it("creates, edits (revalidating removed authors, home, and research), and deletes a published paper", async () => {
    const created = await savePaperAction({
      status: "published",
      data: {
        title: "Perovskite Absorber Efficiency",
        year: 2026,
        venue: "IEEE JPV",
        type: "journal",
        authors: [{ personId: "p-1", name: "Dr A", external: false, corresponding: true }],
        researchAreaIds: ["area-1"],
        tags: ["solar"],
        featured: true,
      },
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const p1AfterCreate = await db.collection<Person>(COLLECTIONS.people).get("p-1");
    const areaAfterCreate = await db
      .collection<ResearchArea>(COLLECTIONS.researchAreas)
      .get("area-1");
    expect(p1AfterCreate?.paperCount).toBe(1);
    expect(areaAfterCreate?.paperCount).toBe(1);
    expect(revalidatedPaths).toContain("/");
    expect(revalidatedPaths).toContain("/papers");
    expect(revalidatedPaths).toContain("/research");
    expect(revalidatedPaths).toContain("/people/dr-a");

    // Edit: swap author from p-1 to p-2 and update title.
    revalidatedPaths.length = 0;
    const updated = await savePaperAction({
      id: created.data.id,
      status: "published",
      data: {
        title: "Perovskite Absorber Efficiency v2",
        year: 2026,
        venue: "IEEE JPV",
        type: "journal",
        authors: [{ personId: "p-2", name: "Dr B", external: false, corresponding: true }],
        researchAreaIds: ["area-1"],
        tags: ["solar"],
        featured: true,
      },
    });
    expect(updated.ok).toBe(true);
    expect((await db.collection<Person>(COLLECTIONS.people).get("p-1"))?.paperCount).toBe(0);
    expect((await db.collection<Person>(COLLECTIONS.people).get("p-2"))?.paperCount).toBe(1);
    expect(revalidatedPaths).toContain("/people/dr-a");
    expect(revalidatedPaths).toContain("/people/dr-b");

    // Delete succeeds even after referenced author & area docs have been deleted.
    await db.collection<Person>(COLLECTIONS.people).delete("p-2");
    await db.collection<ResearchArea>(COLLECTIONS.researchAreas).delete("area-1");
    const deleted = await deletePaperAction(created.data.id);
    expect(deleted.ok).toBe(true);
    expect(await db.collection<Paper>(COLLECTIONS.papers).get(created.data.id)).toBeNull();
  });

  it("refreshes research area pages when a published paper changes, but not for drafts", async () => {
    const data = {
      title: "Half-Heusler Band Structure",
      year: 2026,
      venue: "RSC Advances",
      type: "journal" as const,
      authors: [{ personId: "p-1", name: "Dr A", external: false, corresponding: true }],
      researchAreaIds: [] as string[],
      tags: [],
      featured: false,
    };
    const areas = db.collection<ResearchArea>(COLLECTIONS.researchAreas);

    const draft = await savePaperAction({ status: "draft", data });
    expect(draft.ok).toBe(true);
    if (!draft.ok) return;
    expect(revalidatedTags).not.toContain("research");

    const published = await savePaperAction({ id: draft.data.id, status: "published", data });
    expect(published.ok).toBe(true);
    revalidatedTags.length = 0;

    // Linking an area on a paper that is already published.
    const linked = await savePaperAction({
      id: draft.data.id,
      status: "published",
      data: { ...data, researchAreaIds: ["area-1"] },
    });
    expect(linked.ok).toBe(true);
    expect((await areas.get("area-1"))?.paperCount).toBe(1);
    expect(revalidatedTags).toContain("research");

    revalidatedTags.length = 0;
    expect((await deletePaperAction(draft.data.id)).ok).toBe(true);
    expect((await areas.get("area-1"))?.paperCount).toBe(0);
    expect(revalidatedTags).toContain("research");
  });

  it("requires admin approval for student and alumni papers, blocks direct publish & IDOR, and updates counters on approve/resubmit/delete", async () => {
    for (const role of ["student", "alumni"] as const) {
      currentActor = mkUser({ uid: `${role}-1`, role, personId: "p-1" });
      revalidatedPaths.length = 0;

      // Direct publish by student/alumni must be rejected.
      const directPublish = await savePaperAction({
        status: "published",
        data: {
          title: `Direct publish by ${role}`,
          year: 2026,
          venue: "IEEE Access",
          type: "journal",
          authors: [{ personId: "p-1", name: "Dr A", external: false, corresponding: true }],
          researchAreaIds: ["area-1"],
          tags: ["eee"],
          featured: true,
        },
      });
      expect(directPublish.ok).toBe(false);
      if (!directPublish.ok) expect(directPublish.error.code).toBe("forbidden");

      // Submit for admin review succeeds with featured stripped and paperCount still 0.
      const submitted = await savePaperAction({
        status: "review",
        data: {
          title: `Paper by ${role}`,
          year: 2026,
          venue: "IEEE Access",
          type: "journal",
          authors: [{ personId: "p-1", name: "Dr A", external: false, corresponding: true }],
          researchAreaIds: ["area-1"],
          tags: ["eee"],
          featured: true,
        },
      });
      expect(submitted.ok).toBe(true);
      if (!submitted.ok) return;

      const pendingPaper = await db.collection<Paper>(COLLECTIONS.papers).get(submitted.data.id);
      expect(pendingPaper?.status).toBe("review");
      expect(pendingPaper?.featured).toBe(false);
      expect((await db.collection<Person>(COLLECTIONS.people).get("p-1"))?.paperCount).toBe(0);
      expect(revalidatedPaths).toContain("/portal/papers");

      // Student/alumni cannot self-approve their submission.
      const selfApprove = await approvePaperAction(submitted.data.id);
      expect(selfApprove.ok).toBe(false);
      if (!selfApprove.ok) expect(selfApprove.error.code).toBe("forbidden");

      // Admin approves & publishes the submission → status=published and paperCount increments.
      currentActor = mkUser({ uid: "admin-1", role: "admin" });
      const approved = await approvePaperAction(submitted.data.id);
      expect(approved.ok).toBe(true);
      const publishedPaper = await db.collection<Paper>(COLLECTIONS.papers).get(submitted.data.id);
      expect(publishedPaper?.status).toBe("published");
      expect((await db.collection<Person>(COLLECTIONS.people).get("p-1"))?.paperCount).toBe(1);

      // Owner editing & resubmitting for review moves it back to review and decrements counter.
      currentActor = mkUser({ uid: `${role}-1`, role, personId: "p-1" });
      const edited = await savePaperAction({
        id: submitted.data.id,
        status: "review",
        data: {
          title: `Paper by ${role} (edited)`,
          year: 2026,
          venue: "IEEE Access",
          type: "journal",
          authors: [{ personId: "p-1", name: "Dr A", external: false, corresponding: true }],
          researchAreaIds: ["area-1"],
          tags: ["eee"],
          featured: true,
        },
      });
      expect(edited.ok).toBe(true);
      const afterEdit = await db.collection<Paper>(COLLECTIONS.papers).get(submitted.data.id);
      expect(afterEdit?.title).toBe(`Paper by ${role} (edited)`);
      expect(afterEdit?.status).toBe("review");
      expect(afterEdit?.featured).toBe(false);
      expect((await db.collection<Person>(COLLECTIONS.people).get("p-1"))?.paperCount).toBe(0);

      // Another student cannot edit or delete this paper (IDOR).
      currentActor = mkUser({ uid: "other-student", role: "student", personId: "p-2" });
      const idorEdit = await savePaperAction({
        id: submitted.data.id,
        status: "draft",
        data: {
          title: "Hijacked",
          year: 2026,
          type: "journal",
          authors: [{ name: "Attacker", external: true, corresponding: true }],
          researchAreaIds: [],
          tags: [],
          featured: false,
        },
      });
      expect(idorEdit.ok).toBe(false);
      if (!idorEdit.ok) expect(idorEdit.error.code).toBe("forbidden");

      const idorDelete = await deletePaperAction(submitted.data.id);
      expect(idorDelete.ok).toBe(false);
      if (!idorDelete.ok) expect(idorDelete.error.code).toBe("forbidden");

      // Original owner can delete their own paper.
      currentActor = mkUser({ uid: `${role}-1`, role, personId: "p-1" });
      const deleted = await deletePaperAction(submitted.data.id);
      expect(deleted.ok).toBe(true);
      expect(await db.collection<Paper>(COLLECTIONS.papers).get(submitted.data.id)).toBeNull();
    }
  });

  it("blocks pending and unauthenticated users from creating papers", async () => {
    currentActor = mkUser({ uid: "pend-1", role: "pending", status: "pending" });
    const pendingRes = await savePaperAction({
      status: "draft",
      data: {
        title: "Pending User Paper",
        year: 2026,
        type: "journal",
        authors: [{ name: "Pending", external: true, corresponding: true }],
        researchAreaIds: [],
        tags: [],
        featured: false,
      },
    });
    expect(pendingRes.ok).toBe(false);
    if (!pendingRes.ok) expect(pendingRes.error.code).toBe("pending-approval");

    currentActor = null;
    const anonRes = await savePaperAction({
      status: "draft",
      data: {
        title: "Anon Paper",
        year: 2026,
        type: "journal",
        authors: [{ name: "Anon", external: true, corresponding: true }],
        researchAreaIds: [],
        tags: [],
        featured: false,
      },
    });
    expect(anonRes.ok).toBe(false);
    if (!anonRes.ok) expect(anonRes.error.code).toBe("unauthenticated");
  });

  it("enforces admin-only approve, idempotent double-approve, archived rejection, and blocks student archiving", async () => {
    // Student cannot archive directly
    currentActor = mkUser({ uid: "stu-2", role: "student", personId: "p-1" });
    const archiveAttempt = await savePaperAction({
      status: "archived",
      data: {
        title: "Student Archive Attempt",
        year: 2026,
        type: "journal",
        authors: [{ personId: "p-1", name: "Dr A", external: false, corresponding: true }],
        researchAreaIds: ["area-1"],
        tags: [],
        featured: false,
      },
    });
    expect(archiveAttempt.ok).toBe(false);
    if (!archiveAttempt.ok) expect(archiveAttempt.error.code).toBe("forbidden");

    // Submit valid review paper
    const submitted = await savePaperAction({
      status: "review",
      data: {
        title: "Review Hardening Paper",
        year: 2026,
        type: "journal",
        authors: [{ personId: "p-1", name: "Dr A", external: false, corresponding: true }],
        researchAreaIds: ["area-1"],
        tags: [],
        featured: false,
      },
    });
    expect(submitted.ok).toBe(true);
    if (!submitted.ok) return;

    // Teacher cannot approve another user's paper (requires papers:edit-any / admin+)
    currentActor = mkUser({ uid: "teach-1", role: "teacher", personId: "p-2" });
    const teacherApprove = await approvePaperAction(submitted.data.id);
    expect(teacherApprove.ok).toBe(false);
    if (!teacherApprove.ok) expect(teacherApprove.error.code).toBe("forbidden");

    // Concurrent admin double-approve only increments paperCount once
    currentActor = mkUser({ uid: "admin-1", role: "admin" });
    const [a1, a2] = await Promise.all([
      approvePaperAction(submitted.data.id),
      approvePaperAction(submitted.data.id),
    ]);
    expect(a1.ok).toBe(true);
    expect(a2.ok).toBe(true);
    expect((await db.collection<Person>(COLLECTIONS.people).get("p-1"))?.paperCount).toBe(1);

    // Archived paper cannot be approved directly
    await db
      .collection<Paper>(COLLECTIONS.papers)
      .update(submitted.data.id, { status: "archived" });
    const archivedApprove = await approvePaperAction(submitted.data.id);
    expect(archivedApprove.ok).toBe(false);
    if (!archivedApprove.ok) expect(archivedApprove.error.code).toBe("conflict");
  });

  it("blocks duplicate normalized DOIs and lets tagged co-authors toggle profile visibility atomically", async () => {
    currentActor = mkUser({ uid: "stu-1", role: "student", personId: "p-1" });
    const created = await savePaperAction({
      status: "review",
      data: {
        title: "Halide Double Perovskite Absorbers",
        year: 2026,
        venue: "RSC Advances",
        type: "journal",
        doi: "https://doi.org/10.1039/D6RA00001A",
        authors: [
          { personId: "p-1", name: "Dr A", external: false, corresponding: false },
          { personId: "p-2", name: "Dr B", external: false, corresponding: true },
        ],
        researchAreaIds: ["area-1"],
        tags: ["perovskite"],
        featured: false,
      },
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    // Duplicate DOI with different casing/prefix must be rejected.
    currentActor = mkUser({ uid: "stu-2", role: "student", personId: "p-2" });
    const dup = await savePaperAction({
      status: "review",
      data: {
        title: "Halide Double Perovskite Absorbers (Duplicate)",
        year: 2026,
        type: "journal",
        doi: "10.1039/d6ra00001a",
        authors: [{ personId: "p-2", name: "Dr B", external: false, corresponding: true }],
        researchAreaIds: [],
        tags: [],
        featured: false,
      },
    });
    expect(dup.ok).toBe(false);
    if (!dup.ok) expect(dup.error.code).toBe("conflict");

    // Admin publishes: submitter (p-1) is on profile immediately, tagged co-author (p-2) opts in.
    currentActor = mkUser({ uid: "admin-1", role: "admin" });
    const approved = await approvePaperAction(created.data.id);
    expect(approved.ok).toBe(true);
    expect((await db.collection<Person>(COLLECTIONS.people).get("p-1"))?.paperCount).toBe(1);
    expect((await db.collection<Person>(COLLECTIONS.people).get("p-2"))?.paperCount).toBe(0);

    // Non-tagged user cannot toggle profile visibility (IDOR protection).
    currentActor = mkUser({ uid: "other-1", role: "student", personId: "p-other" });
    const forbidden = await togglePaperOnMyProfileAction({ paperId: created.data.id, show: true });
    expect(forbidden.ok).toBe(false);
    if (!forbidden.ok) expect(forbidden.error.code).toBe("forbidden");

    // Tagged co-author (p-2) opts in -> paperCount increments to 1.
    currentActor = mkUser({ uid: "stu-2", role: "student", personId: "p-2" });
    const optedIn = await togglePaperOnMyProfileAction({ paperId: created.data.id, show: true });
    expect(optedIn.ok).toBe(true);
    expect((await db.collection<Person>(COLLECTIONS.people).get("p-2"))?.paperCount).toBe(1);
    const afterOptIn = await db.collection<Paper>(COLLECTIONS.papers).get(created.data.id);
    expect(afterOptIn?.profileAuthorIds).toContain("p-2");

    // Tagged co-author (p-2) removes from profile -> paperCount decrements back to 0, still tagged in authorIds.
    const optedOut = await togglePaperOnMyProfileAction({ paperId: created.data.id, show: false });
    expect(optedOut.ok).toBe(true);
    expect((await db.collection<Person>(COLLECTIONS.people).get("p-2"))?.paperCount).toBe(0);
    const afterOptOut = await db.collection<Paper>(COLLECTIONS.papers).get(created.data.id);
    expect(afterOptOut?.profileAuthorIds).not.toContain("p-2");
    expect(afterOptOut?.authorIds).toContain("p-2");
  });
});
