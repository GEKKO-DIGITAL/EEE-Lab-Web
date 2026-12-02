// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache: <T extends (...args: never[]) => unknown>(fn: T) => fn,
}));

const sessionState = vi.hoisted(() => ({ user: null as User | null }));

vi.mock("@/lib/auth/session", () => ({
  getCurrentUser: vi.fn(async () => sessionState.user),
  getSessionClaims: vi.fn(async () =>
    sessionState.user
      ? {
          uid: sessionState.user.uid,
          email: sessionState.user.email,
          name: sessionState.user.displayName,
          picture: null,
          role: sessionState.user.role,
          status: sessionState.user.status,
          personId: sessionState.user.personId,
          sv: sessionState.user.sessionVersion,
          rv: Math.floor(Date.now() / 1000),
        }
      : null,
  ),
  clearSessionCookie: vi.fn(async () => {}),
  issueSessionCookie: vi.fn(async () => {}),
}));

vi.mock("@/lib/auth/guards", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    requestMeta: vi.fn(async () => ({})),
  };
});

import {
  COLLECTIONS,
  eventRoom,
  personSchema,
  type Event,
  type Opportunity,
  type Person,
  type Project,
  type User,
} from "@eee/schemas";

import { changeRoleAction, setAccountStatusAction } from "@/features/accounts/actions";
import { saveAchievementAction } from "@/features/achievements/actions";
import { signOut } from "@/features/auth/service";
import {
  cancelRegistrationAction,
  deleteEventAction,
  registerForEventAction,
  saveEventAction,
} from "@/features/events/actions";
import {
  approveGraduationRequestAction,
  rejectGraduationRequestAction,
  submitGraduationExtendAction,
} from "@/features/graduation/actions";
import {
  runAlumniTransitionPass,
  syncLinkedRoleForPersonType,
} from "@/features/graduation/transition";
import { saveNewsAction, setNewsStatusAction } from "@/features/news/actions";
import { applyToOpportunityAction } from "@/features/opportunities/actions";
import { moderateOpportunityAction } from "@/features/opportunities/admin-actions";
import { savePaperAction } from "@/features/papers/actions";
import {
  reviewProjectAction,
  submitProjectAction,
  withdrawProjectAction,
} from "@/features/projects/actions";
import {
  featureProjectAction,
  republishProjectAction,
  unpublishProjectAction,
} from "@/features/projects/admin-actions";
import { approveRegistrationAction } from "@/features/registrations/actions";
import { saveResearchAreaAction } from "@/features/research/actions";
import { getDb } from "@/lib/db";
import { setRealtimeBus, type RealtimeBus } from "@/lib/realtime/hub";

type BusCall =
  | { op: "emit"; rooms: string[]; event: string; payload: unknown }
  | { op: "join"; uid: string; room: string }
  | { op: "leave"; uid: string; room: string }
  | { op: "revoke"; uid: string; reason: string }
  | { op: "roleChanged"; uid: string; nextRole: string };

function mkUser(overrides: Partial<User> & { uid: string; role: User["role"] }): User {
  const now = "2026-01-01T00:00:00.000Z";
  return {
    tenantId: "eee",
    email: `${overrides.uid}@eee.test`,
    emailVerified: true,
    displayName: overrides.displayName ?? overrides.uid,
    photoURL: null,
    status: "active",
    personId: overrides.personId ?? null,
    providers: ["password"],
    requestedRole: null,
    requestedStudentId: null,
    requestedBatch: null,
    requestedGraduationYear: null,
    note: null,
    proof: null,
    sessionVersion: 1,
    lastLoginAt: now,
    approvedAt: now,
    approvedBy: "admin",
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function mkPerson(id: string, fullName: string, type: Person["type"], userUid: string): Person {
  const now = "2026-01-01T00:00:00.000Z";
  return personSchema.parse({
    id,
    slug: id,
    type,
    firstName: fullName,
    lastName: "Member",
    fullName,
    firstNameLower: fullName.toLowerCase(),
    lastNameLower: "member",
    fullNameLower: fullName.toLowerCase(),
    sortName: `member ${fullName.toLowerCase()}`,
    graduationYear: type === "student" ? 2027 : null,
    userUid,
    createdAt: now,
    updatedAt: now,
  });
}

describe("domain server actions -> notification emission & socket lifecycle", () => {
  let calls: BusCall[];
  let student: User;
  let alumni: User;
  let teacher: User;
  let admin: User;
  let superadmin: User;

  beforeEach(async () => {
    globalThis.__eeeMemoryDb = undefined;
    globalThis.__eeeMemorySeeded = undefined;
    calls = [];
    const bus: RealtimeBus = {
      emitToRooms(rooms, event, payload) {
        calls.push({ op: "emit", rooms, event, payload });
      },
      joinRoomForUser(uid, room) {
        calls.push({ op: "join", uid, room });
      },
      leaveRoomForUser(uid, room) {
        calls.push({ op: "leave", uid, room });
      },
      revokeUserSockets(uid, reason) {
        calls.push({ op: "revoke", uid, reason });
      },
      notifyRoleChanged(uid, nextRole) {
        calls.push({ op: "roleChanged", uid, nextRole });
      },
    };
    setRealtimeBus(bus);

    const db = await getDb();
    student = mkUser({
      uid: "dom-student",
      role: "student",
      displayName: "Ayesha",
      personId: "p-dom-student",
    });
    alumni = mkUser({
      uid: "dom-alumni",
      role: "alumni",
      displayName: "Tariq",
      personId: "p-dom-alumni",
    });
    teacher = mkUser({
      uid: "dom-teacher",
      role: "teacher",
      displayName: "Dr. Karim",
      personId: "p-dom-teacher",
    });
    admin = mkUser({ uid: "dom-admin", role: "admin", displayName: "Office Admin" });
    superadmin = mkUser({ uid: "dom-superadmin", role: "superadmin", displayName: "Dept Chair" });

    const users = db.collection<User & { id: string }>(COLLECTIONS.users);
    for (const u of [student, alumni, teacher, admin, superadmin]) {
      await users.set(u.uid, { ...u, id: u.uid });
    }

    const people = db.collection<Person>(COLLECTIONS.people);
    await people.set("p-dom-student", mkPerson("p-dom-student", "Ayesha", "student", student.uid));
    await people.set("p-dom-alumni", mkPerson("p-dom-alumni", "Tariq", "alumni", alumni.uid));
    await people.set(
      "p-dom-teacher",
      mkPerson("p-dom-teacher", "Dr. Karim", "teacher", teacher.uid),
    );
  });

  afterEach(() => {
    setRealtimeBus(null);
    sessionState.user = null;
  });

  it("emits project.submitted to supervisor Teacher and project.reviewed back to Student", async () => {
    const db = await getDb();
    const project: Project = {
      id: "proj-dom-1",
      tenantId: "eee",
      slug: "smart-grid-meter",
      title: "Smart Grid Meter",
      summary: "IoT metering",
      abstract: "A comprehensive smart grid metering architecture with real-time harmonic sensing.",
      type: "capstone",
      year: 2026,
      students: [{ personId: "p-dom-student", name: "Ayesha", slug: "p-dom-student" }],
      studentIds: ["p-dom-student"],
      supervisor: { personId: "p-dom-teacher", name: "Dr. Karim", slug: "p-dom-teacher" },
      supervisorId: "p-dom-teacher",
      researchAreaIds: [],
      tags: ["iot"],
      repoUrl: null,
      demoUrl: null,
      reportPath: null,
      coverPath: null,
      status: "draft",
      submittedAt: null,
      reviewedAt: null,
      reviewedBy: null,
      reviewSummary: null,
      featured: false,
      searchTokens: [],
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      createdBy: student.uid,
    };
    await db.collection<Project>(COLLECTIONS.projects).set(project.id, project);

    sessionState.user = student;
    const subRes = await submitProjectAction(project.id);
    expect(subRes.ok).toBe(true);
    expect(
      calls.some(
        (c) =>
          c.op === "emit" &&
          c.rooms.includes(`user:${teacher.uid}`) &&
          c.event === "notification:new",
      ),
    ).toBe(true);

    calls = [];
    sessionState.user = teacher;
    const revRes = await reviewProjectAction(project.id, {
      decision: "approve",
      text: "Excellent prototype and measurements.",
    });
    expect(revRes.ok).toBe(true);
    expect(
      calls.some(
        (c) =>
          c.op === "emit" &&
          c.rooms.includes(`user:${student.uid}`) &&
          c.event === "notification:new",
      ),
    ).toBe(true);
  });

  it("publishes audience-isolated news broadcasts strictly to Student/Teacher (never Alumni/Admin)", async () => {
    sessionState.user = admin;
    const res = await saveNewsAction({
      status: "published",
      data: {
        title: "Exam Schedule Notice",
        excerpt: "Midterm rooms updated.",
        body: "Check noticeboard.",
        kind: "notice",
        audience: "students",
        pinned: false,
      },
    });
    expect(res.ok).toBe(true);
    const emit = calls.find((c) => c.op === "emit" && c.event === "notification:new");
    expect(emit && emit.op === "emit" ? emit.rooms : []).toEqual(["role:student", "role:teacher"]);
  });

  it("tracks event rooms on register/cancel and broadcasts schedule updates to event:<id>", async () => {
    sessionState.user = teacher;
    const createRes = await saveEventAction({
      status: "published",
      data: {
        title: "Power Systems Workshop",
        summary: "Hands-on ETAP session",
        description: "Bring laptops.",
        type: "workshop",
        startAt: "2027-06-15T10:00:00.000Z",
        endAt: "2027-06-15T12:00:00.000Z",
        location: "Lab 201",
        isOnline: false,
        registrationOpen: true,
        organizerIds: ["p-dom-teacher"],
        audience: "public",
        featured: false,
      },
    });
    expect(createRes.ok).toBe(true);
    if (!createRes.ok) return;
    const eventId = createRes.data.id;

    calls = [];
    sessionState.user = student;
    const regRes = await registerForEventAction(eventId);
    expect(regRes.ok).toBe(true);
    expect(
      calls.some((c) => c.op === "join" && c.uid === student.uid && c.room === eventRoom(eventId)),
    ).toBe(true);
    expect(calls.some((c) => c.op === "emit" && c.rooms.includes(`user:${teacher.uid}`))).toBe(
      true,
    );

    // Update schedule -> emits to event:<id>
    calls = [];
    sessionState.user = teacher;
    const ev = await (await getDb()).collection<Event>(COLLECTIONS.events).get(eventId);
    const updateRes = await saveEventAction({
      id: eventId,
      status: "published",
      data: {
        title: ev!.title,
        summary: ev!.summary ?? "",
        description: ev!.description ?? "",
        type: ev!.type,
        startAt: "2027-06-16T10:00:00.000Z",
        endAt: "2027-06-16T12:00:00.000Z",
        location: "Lab 305",
        isOnline: false,
        registrationOpen: true,
        organizerIds: ["p-dom-teacher"],
        audience: "public",
        featured: false,
      },
    });
    expect(updateRes.ok).toBe(true);
    expect(calls.some((c) => c.op === "emit" && c.rooms.includes(eventRoom(eventId)))).toBe(true);

    // Cancel registration -> leaves room
    calls = [];
    sessionState.user = student;
    const cancelRes = await cancelRegistrationAction(eventId);
    expect(cancelRes.ok).toBe(true);
    expect(
      calls.some((c) => c.op === "leave" && c.uid === student.uid && c.room === eventRoom(eventId)),
    ).toBe(true);
  });

  it("emits opportunity moderation broadcast + direct poster alert + application alert", async () => {
    const db = await getDb();
    const opp: Opportunity = {
      id: "opp-dom-1",
      tenantId: "eee",
      title: "Embedded Firmware Intern",
      organization: "Neural Semiconductor",
      kind: "internship",
      location: "Dhaka",
      isRemote: false,
      summary: "STM32 firmware role",
      description: "Work on motor controllers.",
      applyUrl: null,
      applyEmail: null,
      deadline: "2027-12-01T00:00:00.000Z",
      postedBy: { personId: "p-dom-alumni", name: "Tariq", slug: "p-dom-alumni" },
      postedByUid: alumni.uid,
      status: "review",
      applicantCount: 0,
      searchTokens: [],
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      createdBy: alumni.uid,
    };
    await db.collection<Opportunity>(COLLECTIONS.opportunities).set(opp.id, opp);

    sessionState.user = admin;
    const modRes = await moderateOpportunityAction({ id: opp.id, status: "published" });
    expect(modRes.ok).toBe(true);
    expect(calls.some((c) => c.op === "emit" && c.rooms.includes(`user:${alumni.uid}`))).toBe(true);
    expect(calls.some((c) => c.op === "emit" && c.rooms.includes("role:student"))).toBe(true);

    calls = [];
    sessionState.user = student;
    const applyRes = await applyToOpportunityAction(opp.id, { message: "Excited to apply!" });
    expect(applyRes.ok).toBe(true);
    expect(calls.some((c) => c.op === "emit" && c.rooms.includes(`user:${alumni.uid}`))).toBe(true);
  });

  it("changeRoleAction emits notification and roleChanged WITHOUT prematurely firing revokeUserSockets", async () => {
    sessionState.user = admin;
    const res = await changeRoleAction({ uid: student.uid, role: "alumni" });
    expect(res.ok).toBe(true);

    // Must NOT have called revokeUserSockets before roleChanged
    expect(calls.some((c) => c.op === "revoke" && c.uid === student.uid)).toBe(false);
    const emitIdx = calls.findIndex(
      (c) => c.op === "emit" && c.rooms.includes(`user:${student.uid}`),
    );
    const roleIdx = calls.findIndex(
      (c) => c.op === "roleChanged" && c.uid === student.uid && c.nextRole === "alumni",
    );
    expect(emitIdx).toBeGreaterThanOrEqual(0);
    expect(roleIdx).toBeGreaterThan(emitIdx);
  });

  it("setAccountStatusAction emits ONLY suspended revocation (never pre-revoking with reason revoked)", async () => {
    sessionState.user = superadmin;
    const res = await setAccountStatusAction({ uid: student.uid, status: "suspended" });
    expect(res.ok).toBe(true);

    const revokes = calls.filter((c) => c.op === "revoke" && c.uid === student.uid);
    expect(revokes).toEqual([{ op: "revoke", uid: student.uid, reason: "suspended" }]);
  });

  it("emits notifications for graduation extend/reject, linked person role sync, and registration approval", async () => {
    const db = await getDb();
    // Set student's expected graduation year to current Dhaka year so extension requests are eligible
    await db
      .collection<Person>(COLLECTIONS.people)
      .update("p-dom-student", { graduationYear: 2026 });

    // Submit + approve graduation extension
    sessionState.user = student;
    const submitExt = await submitGraduationExtendAction({
      requestedGraduationYear: 2027,
      reason: "Medical leave during spring semester.",
    });
    expect(submitExt.ok).toBe(true);

    calls = [];
    sessionState.user = admin;
    const approveExt = await approveGraduationRequestAction({
      personId: "p-dom-student",
      reviewNote: "Approved by department.",
    });
    expect(approveExt.ok).toBe(true);
    expect(calls.some((c) => c.op === "emit" && c.rooms.includes(`user:${student.uid}`))).toBe(
      true,
    );

    // Move graduation year back to 2026, submit a second extension, and reject it
    await db
      .collection<Person>(COLLECTIONS.people)
      .update("p-dom-student", { graduationYear: 2026 });
    sessionState.user = student;
    const submitExt2 = await submitGraduationExtendAction({
      requestedGraduationYear: 2027,
      reason: "Additional research semester.",
    });
    expect(submitExt2.ok).toBe(true);

    calls = [];
    sessionState.user = admin;
    const rejectExt = await rejectGraduationRequestAction({
      personId: "p-dom-student",
      reviewNote: "Insufficient documentation.",
    });
    expect(rejectExt.ok).toBe(true);
    expect(calls.some((c) => c.op === "emit" && c.rooms.includes(`user:${student.uid}`))).toBe(
      true,
    );

    // syncLinkedRoleForPersonType emits account.role_changed and notifyRoleChanged without pre-revoke
    calls = [];
    const synced = await syncLinkedRoleForPersonType(
      { id: "p-dom-student", userUid: student.uid },
      "alumni",
    );
    expect(synced).toBe(true);
    expect(calls.some((c) => c.op === "revoke" && c.uid === student.uid)).toBe(false);
    expect(
      calls.some((c) => c.op === "roleChanged" && c.uid === student.uid && c.nextRole === "alumni"),
    ).toBe(true);

    // approveRegistrationAction emits account.approved to newly activated student
    const pendingApplicant = mkUser({
      uid: "dom-pending-1",
      role: "pending",
      status: "pending",
      displayName: "New Applicant",
      requestedRole: "student",
      requestedGraduationYear: 2029,
    });
    await db
      .collection<User & { id: string }>(COLLECTIONS.users)
      .set(pendingApplicant.uid, { ...pendingApplicant, id: pendingApplicant.uid });
    calls = [];
    sessionState.user = admin;
    const regApprove = await approveRegistrationAction({
      uid: pendingApplicant.uid,
      role: "student",
      link: { mode: "none" },
    });
    expect(regApprove.ok).toBe(true);
    expect(
      calls.some((c) => c.op === "emit" && c.rooms.includes(`user:${pendingApplicant.uid}`)),
    ).toBe(true);
  });

  it("emits notifications for project withdraw/feature/unpublish/republish, papers, achievements, research head, news publish, and event delete", async () => {
    const db = await getDb();
    const project: Project = {
      id: "proj-dom-2",
      tenantId: "eee",
      slug: "inverter-control",
      title: "Inverter Control",
      summary: "DSP inverter",
      abstract:
        "A closed-loop DSP-based three-phase inverter controller with harmonic suppression.",
      type: "capstone",
      year: 2026,
      students: [{ personId: "p-dom-student", name: "Ayesha", slug: "p-dom-student" }],
      studentIds: ["p-dom-student"],
      supervisor: { personId: "p-dom-teacher", name: "Dr. Karim", slug: "p-dom-teacher" },
      supervisorId: "p-dom-teacher",
      researchAreaIds: [],
      tags: ["power"],
      repoUrl: null,
      demoUrl: null,
      reportPath: null,
      coverPath: null,
      status: "submitted",
      submittedAt: "2026-01-01T00:00:00.000Z",
      reviewedAt: null,
      reviewedBy: null,
      reviewSummary: null,
      featured: false,
      searchTokens: [],
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      createdBy: student.uid,
    };
    await db.collection<Project>(COLLECTIONS.projects).set(project.id, project);

    // Withdraw -> notifies supervisor
    sessionState.user = student;
    expect((await withdrawProjectAction(project.id)).ok).toBe(true);
    expect(calls.some((c) => c.op === "emit" && c.rooms.includes(`user:${teacher.uid}`))).toBe(
      true,
    );

    // Publish -> feature -> unpublish -> republish -> notifies student
    await db.collection<Project>(COLLECTIONS.projects).update(project.id, { status: "published" });
    sessionState.user = admin;
    for (const run of [
      () => featureProjectAction({ id: project.id, featured: true }),
      () => unpublishProjectAction({ id: project.id }),
      () => republishProjectAction({ id: project.id }),
    ]) {
      calls = [];
      expect((await run()).ok).toBe(true);
      expect(calls.some((c) => c.op === "emit" && c.rooms.includes(`user:${student.uid}`))).toBe(
        true,
      );
    }

    // Paper published -> notifies student co-author
    calls = [];
    sessionState.user = teacher;
    const paperRes = await savePaperAction({
      status: "published",
      data: {
        title: "High-Efficiency GaN Converter",
        year: 2026,
        type: "journal",
        venue: "IEEE Transactions on Power Electronics",
        authors: [
          { personId: "p-dom-teacher", name: "Dr. Karim", corresponding: true },
          { personId: "p-dom-student", name: "Ayesha", corresponding: false },
        ],
        researchAreaIds: [],
        tags: ["gan"],
        featured: false,
      },
    });
    expect(paperRes.ok).toBe(true);
    expect(calls.some((c) => c.op === "emit" && c.rooms.includes(`user:${student.uid}`))).toBe(
      true,
    );

    // Achievement published -> notifies recipient
    calls = [];
    sessionState.user = admin;
    const achRes = await saveAchievementAction({
      status: "published",
      data: {
        title: "IEEE Best Paper Award",
        kind: "award",
        year: 2026,
        recipientIds: ["p-dom-student"],
        featured: false,
      },
    });
    expect(achRes.ok).toBe(true);
    expect(calls.some((c) => c.op === "emit" && c.rooms.includes(`user:${student.uid}`))).toBe(
      true,
    );

    // Research area head assigned -> notifies teacher (research:manage requires superadmin)
    calls = [];
    sessionState.user = superadmin;
    const raRes = await saveResearchAreaAction({
      data: {
        name: "Power Electronics Lab",
        headPersonId: "p-dom-teacher",
        icon: "cpu",
        order: 1,
        active: true,
      },
    });
    expect(raRes.ok).toBe(true);
    expect(calls.some((c) => c.op === "emit" && c.rooms.includes(`user:${teacher.uid}`))).toBe(
      true,
    );

    // Draft news -> setNewsStatusAction(published) -> broadcasts to alumni + teacher
    calls = [];
    sessionState.user = admin;
    const draftNews = await saveNewsAction({
      status: "draft",
      data: {
        title: "Alumni Meetup",
        excerpt: "Annual gathering.",
        body: "Details inside.",
        kind: "news",
        audience: "alumni",
        pinned: false,
      },
    });
    expect(draftNews.ok).toBe(true);
    expect(calls).toHaveLength(0);
    if (draftNews.ok) {
      expect((await setNewsStatusAction({ id: draftNews.data.id, status: "published" })).ok).toBe(
        true,
      );
      expect(calls.some((c) => c.op === "emit" && c.rooms.includes("role:alumni"))).toBe(true);
    }

    // Event with registrant deleted -> broadcasts event.cancelled to event:<id>
    sessionState.user = teacher;
    const evRes = await saveEventAction({
      status: "published",
      data: {
        title: "Lab Safety Briefing",
        summary: "Mandatory",
        description: "Safety rules",
        type: "seminar",
        startAt: "2027-07-01T10:00:00.000Z",
        endAt: "2027-07-01T11:00:00.000Z",
        location: "Room 101",
        isOnline: false,
        registrationOpen: true,
        organizerIds: ["p-dom-teacher"],
        audience: "public",
        featured: false,
      },
    });
    expect(evRes.ok).toBe(true);
    if (evRes.ok) {
      sessionState.user = student;
      expect((await registerForEventAction(evRes.data.id)).ok).toBe(true);
      calls = [];
      sessionState.user = admin;
      expect((await deleteEventAction(evRes.data.id)).ok).toBe(true);
      expect(calls.some((c) => c.op === "emit" && c.rooms.includes(eventRoom(evRes.data.id)))).toBe(
        true,
      );
    }
  });

  it("runAlumniTransitionPass emits graduation.auto_transitioned + notifyRoleChanged, and signOut revokes sockets with reason logout", async () => {
    const db = await getDb();
    // Make student overdue for graduation (expected 2025 < 2026)
    await db
      .collection<Person>(COLLECTIONS.people)
      .update("p-dom-student", { graduationYear: 2025 });

    calls = [];
    const summary = await runAlumniTransitionPass(admin, new Date("2026-06-01T00:00:00.000Z"));
    expect(summary.transitionedPeople).toBeGreaterThanOrEqual(1);
    const updatedPerson = await db.collection<Person>(COLLECTIONS.people).get("p-dom-student");
    expect(updatedPerson?.type).toBe("alumni");
    expect(calls.some((c) => c.op === "emit" && c.rooms.includes(`user:${student.uid}`))).toBe(
      true,
    );
    expect(
      calls.some((c) => c.op === "roleChanged" && c.uid === student.uid && c.nextRole === "alumni"),
    ).toBe(true);

    // signOut revokes sockets with reason "logout"
    calls = [];
    sessionState.user = teacher;
    await signOut();
    expect(calls).toContainEqual({ op: "revoke", uid: teacher.uid, reason: "logout" });
  });
});
