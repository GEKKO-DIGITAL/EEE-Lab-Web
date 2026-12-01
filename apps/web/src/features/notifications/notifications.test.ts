import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  audienceToRoleRooms,
  COLLECTIONS,
  personSchema,
  roleRoom,
  type Person,
  type User,
} from "@eee/schemas";

import { GET as listNotificationsRoute } from "@/app/api/portal/notifications/route";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/features/notifications/actions";
import {
  emitBroadcastNotification,
  emitDirectNotification,
  emitDirectToPeople,
} from "@/features/notifications/emit";
import {
  computeUnreadCount,
  getInitialNotifications,
  getNotificationState,
  listNotificationsPage,
  markAllNotificationsRead,
  markNotificationRead,
  syncNotificationsSince,
  trackEventRoomRegistration,
  untrackEventRoomRegistration,
} from "@/features/notifications/notifications.repo";
import { resolveUserBroadcastRooms } from "@/features/notifications/rooms";
import { getDb } from "@/lib/db";
import { seedDatabase } from "@/lib/fixtures/seed";
import { setRealtimeBus, type RealtimeBus } from "@/lib/realtime/hub";

const mockSession = vi.hoisted(() => ({
  currentUser: null as User | null,
}));

vi.mock("@/lib/auth/session", () => ({
  getCurrentUser: vi.fn(async () => mockSession.currentUser),
}));

type EmittedEvent = {
  rooms: string[];
  event: string;
  payload: unknown;
  excludeUid?: string | null;
};

function createTestBus(emitted: EmittedEvent[], shouldThrow = false): RealtimeBus {
  return {
    emitToRooms(rooms, event, payload, opts) {
      if (shouldThrow) throw new Error("socket down");
      emitted.push({ rooms, event, payload, excludeUid: opts?.excludeUid });
    },
    joinRoomForUser() {},
    leaveRoomForUser() {},
    revokeUserSockets() {},
    notifyRoleChanged() {},
  };
}

function makeUser(overrides: Partial<User> & { uid: string; role: User["role"] }): User {
  return {
    tenantId: "eee",
    email: `${overrides.uid}@eee.test`,
    emailVerified: true,
    displayName: overrides.displayName ?? `User ${overrides.uid}`,
    photoURL: null,
    status: overrides.status ?? "active",
    personId: overrides.personId ?? null,
    providers: ["password"],
    requestedRole: null,
    requestedStudentId: null,
    requestedBatch: null,
    requestedGraduationYear: null,
    note: null,
    proof: null,
    sessionVersion: 1,
    lastLoginAt: "2026-01-01T00:00:00.000Z",
    approvedAt: "2026-01-01T00:00:00.000Z",
    approvedBy: "demo-admin",
    createdAt: overrides.createdAt ?? "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("notifications repo, emitter, actions & API (Student/Alumni/Teacher only)", () => {
  let emitted: EmittedEvent[];
  let studentA: User;
  let studentB: User;
  let alumniUser: User;
  let teacherUser: User;
  let adminUser: User;
  let pendingUser: User;

  beforeEach(async () => {
    globalThis.__eeeMemoryDb = undefined;
    globalThis.__eeeMemorySeeded = undefined;
    emitted = [];
    setRealtimeBus(createTestBus(emitted));

    const db = await getDb();
    // Clear seeded demo notifications so unit assertions start from a clean slate.
    for (const colName of [
      COLLECTIONS.userNotifications,
      COLLECTIONS.broadcastNotifications,
      COLLECTIONS.notificationState,
    ]) {
      const existing = await db.collection(colName).query();
      for (const row of existing) await db.collection(colName).delete(row.id);
    }

    const users = db.collection<User & { id: string }>(COLLECTIONS.users);
    studentA = makeUser({ uid: "notif-student-a", role: "student", displayName: "Student A" });
    studentB = makeUser({ uid: "notif-student-b", role: "student", displayName: "Student B" });
    alumniUser = makeUser({ uid: "notif-alumni-1", role: "alumni", displayName: "Alumni 1" });
    teacherUser = makeUser({ uid: "notif-teacher-1", role: "teacher", displayName: "Teacher 1" });
    adminUser = makeUser({ uid: "notif-admin-1", role: "admin", displayName: "Admin 1" });
    pendingUser = makeUser({
      uid: "notif-pending-1",
      role: "pending",
      status: "pending",
      displayName: "Pending 1",
    });

    for (const u of [studentA, studentB, alumniUser, teacherUser, adminUser, pendingUser]) {
      await users.set(u.uid, { ...u, id: u.uid });
    }
    mockSession.currentUser = null;
  });

  afterEach(() => {
    setRealtimeBus(null);
    mockSession.currentUser = null;
  });

  it("emits direct notifications idempotently, updates unread counter atomically, and pushes once", async () => {
    const first = await emitDirectNotification({
      recipientUid: studentA.uid,
      type: "project.reviewed",
      category: "project",
      title: "Project approved",
      body: "Your capstone project was published.",
      href: "/portal/projects/proj-1",
      actorName: "Dr. Rahman",
      dedupeKey: "project:review:proj-1:v1",
    });
    const duplicate = await emitDirectNotification({
      recipientUid: studentA.uid,
      type: "project.reviewed",
      category: "project",
      title: "Project approved",
      body: "Your capstone project was published.",
      href: "/portal/projects/proj-1",
      actorName: "Dr. Rahman",
      dedupeKey: "project:review:proj-1:v1",
    });

    expect(first).toBe(true);
    expect(duplicate).toBe(false);
    expect(emitted).toHaveLength(1);
    expect(emitted[0]?.rooms).toEqual([`user:${studentA.uid}`]);
    expect(emitted[0]?.event).toBe("notification:new");

    const initial = await getInitialNotifications(studentA, [roleRoom("student")]);
    expect(initial.unreadCount).toBe(1);
    expect(initial.items).toHaveLength(1);
    expect(initial.items[0]?.scope).toBe("direct");
    expect(initial.items[0]?.read).toBe(false);
    // Privacy: no uid or internal key in DTO
    expect("recipientUid" in (initial.items[0] as Record<string, unknown>)).toBe(false);
  });

  it("never delivers notifications to admin, staff, pending, or suspended accounts", async () => {
    const sentToAdmin = await emitDirectNotification({
      recipientUid: adminUser.uid,
      type: "account.role_changed",
      category: "account",
      title: "Role updated",
      body: "Should be skipped for admins.",
      href: "/portal",
      dedupeKey: "admin-skip-1",
    });
    const sentToPending = await emitDirectNotification({
      recipientUid: pendingUser.uid,
      type: "account.approved",
      category: "account",
      title: "Approved",
      body: "Should be skipped while still pending.",
      href: "/portal",
      dedupeKey: "pending-skip-1",
    });

    expect(sentToAdmin).toBe(false);
    expect(sentToPending).toBe(false);
    expect(emitted).toHaveLength(0);
  });

  it("writes only 1 broadcast doc and isolates student-only vs alumni-only broadcasts", async () => {
    const db = await getDb();
    await emitBroadcastNotification({
      targetRooms: audienceToRoleRooms("students"),
      type: "news.published",
      category: "news",
      title: "Lab Notice",
      body: "Power lab schedule updated.",
      href: "/portal/news/lab-notice",
      actorName: "EEE Office",
      dedupeKey: "news:publish:lab-notice",
    });

    await emitBroadcastNotification({
      targetRooms: audienceToRoleRooms("alumni"),
      type: "news.published",
      category: "news",
      title: "Alumni Reunion",
      body: "Annual alumni dinner opens Friday.",
      href: "/portal/news/alumni-reunion",
      actorName: "EEE Office",
      dedupeKey: "news:publish:alumni-reunion",
    });

    // Only 2 documents total in broadcastNotifications (O(1) per announcement)
    const totalBroadcastDocs = await db.collection(COLLECTIONS.broadcastNotifications).count();
    expect(totalBroadcastDocs).toBe(2);

    const studentView = await getInitialNotifications(studentA, [roleRoom("student")]);
    expect(studentView.items.map((i) => i.title)).toEqual(["Lab Notice"]);
    expect(studentView.unreadCount).toBe(1);

    const alumniView = await getInitialNotifications(alumniUser, [roleRoom("alumni")]);
    expect(alumniView.items.map((i) => i.title)).toEqual(["Alumni Reunion"]);
    expect(alumniView.unreadCount).toBe(1);

    const teacherView = await getInitialNotifications(teacherUser, [roleRoom("teacher")]);
    expect(teacherView.items).toHaveLength(2);
    expect(teacherView.unreadCount).toBe(2);
  });

  it("excludes publishing teacher from their own broadcast unread count and list", async () => {
    await emitBroadcastNotification({
      targetRooms: audienceToRoleRooms("public"),
      excludeUid: teacherUser.uid,
      type: "event.published",
      category: "event",
      title: "VLSI Seminar",
      body: "Friday 3 PM in Room 302.",
      href: "/portal/events/vlsi-seminar",
      actorName: teacherUser.displayName,
      dedupeKey: "event:publish:vlsi-seminar",
    });

    const teacherView = await getInitialNotifications(teacherUser, [roleRoom("teacher")]);
    expect(teacherView.items).toHaveLength(0);
    expect(teacherView.unreadCount).toBe(0);

    const studentView = await getInitialNotifications(studentA, [roleRoom("student")]);
    expect(studentView.items).toHaveLength(1);
    expect(studentView.unreadCount).toBe(1);
  });

  it("enforces IDOR protection on markRead and supports markAllRead cleanly", async () => {
    await emitDirectNotification({
      recipientUid: studentA.uid,
      type: "graduation.extend_approved",
      category: "graduation",
      title: "Extension approved",
      body: "Your graduation year was updated to 2027.",
      href: "/portal/profile",
      dedupeKey: "grad:ext:a",
    });
    await emitBroadcastNotification({
      targetRooms: audienceToRoleRooms("alumni"),
      type: "news.published",
      category: "news",
      title: "Alumni exclusive",
      body: "Alumni mentorship round.",
      href: "/portal/news/alumni-exclusive",
      dedupeKey: "news:alumni-exclusive",
    });

    const aInit = await getInitialNotifications(studentA, [roleRoom("student")]);
    const directId = aInit.items[0]!.id;

    // Student B cannot mark Student A's direct notification read
    await expect(
      markNotificationRead(studentB, [roleRoom("student")], { id: directId, scope: "direct" }),
    ).rejects.toThrow();

    // Student A cannot mark an Alumni-only broadcast read
    const alumniInit = await getInitialNotifications(alumniUser, [roleRoom("alumni")]);
    const alumniBroadcastId = alumniInit.items[0]!.id;
    await expect(
      markNotificationRead(studentA, [roleRoom("student")], {
        id: alumniBroadcastId,
        scope: "broadcast",
      }),
    ).rejects.toThrow();

    // Student A marks their own direct notification read via Server Action
    mockSession.currentUser = studentA;
    const res = await markNotificationReadAction({ id: directId, scope: "direct" });
    expect(res.ok).toBe(true);
    expect(await computeUnreadCount(studentA, [roleRoom("student")])).toBe(0);

    // Emit another direct + broadcast, then markAllRead
    await emitDirectNotification({
      recipientUid: studentA.uid,
      type: "project.featured",
      category: "project",
      title: "Project featured",
      body: "Featured on home page.",
      href: "/portal/projects/p1",
      dedupeKey: "proj:feat:1",
    });
    await emitBroadcastNotification({
      targetRooms: audienceToRoleRooms("students"),
      type: "news.published",
      category: "news",
      title: "Exam Notice",
      body: "Finals schedule published.",
      href: "/portal/news/exam-notice",
      dedupeKey: "news:exam-notice",
    });
    expect(await computeUnreadCount(studentA, [roleRoom("student")])).toBe(2);

    const allRes = await markAllNotificationsReadAction();
    expect(allRes.ok).toBe(true);
    expect(await computeUnreadCount(studentA, [roleRoom("student")])).toBe(0);
  });

  it("paginates merged direct + broadcast streams without duplicates or skips and supports since sync", async () => {
    const t0 = "2026-06-01T10:00:00.000Z";
    const db = await getDb();
    // Temporarily control timestamps by inserting 5 alternating notifications
    let tick = Date.parse(t0);
    const origNow = db.now.bind(db);
    db.now = () => new Date((tick += 1000)).toISOString();
    try {
      await emitDirectNotification({
        recipientUid: studentA.uid,
        type: "project.reviewed",
        category: "project",
        title: "Item 1",
        body: "Body 1",
        href: "/portal/projects/1",
        dedupeKey: "seq-1",
      });
      await emitBroadcastNotification({
        targetRooms: [roleRoom("student")],
        type: "news.published",
        category: "news",
        title: "Item 2",
        body: "Body 2",
        href: "/portal/news/2",
        dedupeKey: "seq-2",
      });
      const watermark = db.now();
      await emitDirectNotification({
        recipientUid: studentA.uid,
        type: "project.featured",
        category: "project",
        title: "Item 3",
        body: "Body 3",
        href: "/portal/projects/3",
        dedupeKey: "seq-3",
      });
      await emitBroadcastNotification({
        targetRooms: [roleRoom("student")],
        type: "event.published",
        category: "event",
        title: "Item 4",
        body: "Body 4",
        href: "/portal/events/4",
        dedupeKey: "seq-4",
      });

      const p1 = await listNotificationsPage(studentA, [roleRoom("student")], { limit: 2 });
      expect(p1.items.map((i) => i.title)).toEqual(["Item 4", "Item 3"]);
      expect(p1.nextCursor).toBeTruthy();

      const p2 = await listNotificationsPage(studentA, [roleRoom("student")], {
        limit: 2,
        cursor: p1.nextCursor,
      });
      expect(p2.items.map((i) => i.title)).toEqual(["Item 2", "Item 1"]);
      expect(p2.nextCursor).toBeNull();

      // Reconnect delta sync returns ONLY missed items after watermark
      const sync = await syncNotificationsSince(studentA, [roleRoom("student")], watermark);
      expect(sync.truncated).toBe(false);
      expect(sync.items.map((i) => i.title)).toEqual(["Item 4", "Item 3"]);
      expect(sync.unreadCount).toBe(4);
    } finally {
      db.now = origNow;
    }
  });

  it("isolates socket push failures so persistence still succeeds", async () => {
    setRealtimeBus(createTestBus(emitted, true));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const ok = await emitDirectNotification({
        recipientUid: studentA.uid,
        type: "project.reviewed",
        category: "project",
        title: "Resilient alert",
        body: "Saved even when socket throws.",
        href: "/portal/projects/p1",
        dedupeKey: "resilient-1",
      });
      expect(ok).toBe(true);
      const init = await getInitialNotifications(studentA, [roleRoom("student")]);
      expect(init.items).toHaveLength(1);
    } finally {
      spy.mockRestore();
    }
  });

  it("enforces Student/Alumni/Teacher-only access and validates query params on GET /api/portal/notifications", async () => {
    const req = (qs = "limit=10") =>
      new NextRequest(`http://localhost:3000/api/portal/notifications?${qs}`);

    const superadminUser = makeUser({ uid: "notif-super-1", role: "superadmin" });
    const masteradminUser = makeUser({ uid: "notif-master-1", role: "masteradmin" });
    const suspendedUser = makeUser({
      uid: "notif-susp-1",
      role: "student",
      status: "suspended",
    });

    // Anonymous -> 401
    mockSession.currentUser = null;
    expect((await listNotificationsRoute(req())).status).toBe(401);

    // Pending, Suspended, Admin, Superadmin, Masteradmin -> 403
    for (const denied of [pendingUser, suspendedUser, adminUser, superadminUser, masteradminUser]) {
      mockSession.currentUser = denied;
      expect((await listNotificationsRoute(req())).status).toBe(403);
    }

    // Student / Alumni / Teacher -> 200
    for (const allowed of [studentA, alumniUser, teacherUser]) {
      mockSession.currentUser = allowed;
      const res = await listNotificationsRoute(req());
      expect(res.status).toBe(200);
      const body = (await res.json()) as { ok: boolean; data: { items: unknown[] } };
      expect(body.ok).toBe(true);
      expect(Array.isArray(body.data.items)).toBe(true);
    }

    // Invalid query params -> 422 JSON envelope without internal stack/Zod leaks
    mockSession.currentUser = studentA;
    for (const badQs of ["limit=0", "limit=51", "limit=abc", "category=invalid"]) {
      const badRes = await listNotificationsRoute(req(badQs));
      expect(badRes.status).toBe(422);
      const raw = await badRes.text();
      expect(raw).not.toMatch(/ZodError|stack|recipientUid/i);
    }

    // Valid category filter returns strictly matching category
    await emitBroadcastNotification({
      targetRooms: [roleRoom("student")],
      type: "news.published",
      category: "news",
      title: "Filtered Notice",
      body: "Only news.",
      href: "/portal/news/filtered",
      dedupeKey: "api-filter-news",
    });
    await emitDirectNotification({
      recipientUid: studentA.uid,
      type: "project.reviewed",
      category: "project",
      title: "Filtered Project",
      body: "Project update.",
      href: "/portal/projects/filtered",
      dedupeKey: "api-filter-project",
    });
    const newsRes = await listNotificationsRoute(req("limit=10&category=news"));
    expect(newsRes.status).toBe(200);
    const newsBody = (await newsRes.json()) as {
      ok: boolean;
      data: { items: Array<{ category: string; title: string }> };
    };
    expect(newsBody.data.items.map((i) => i.title)).toEqual(["Filtered Notice"]);
  });

  it("emitDirectToPeople resolves linked active member roles and skips unlinked or admin accounts", async () => {
    const db = await getDb();
    const people = db.collection<Person>(COLLECTIONS.people);
    const makePerson = (
      id: string,
      fullName: string,
      type: Person["type"],
      userUid: string | null,
    ) =>
      personSchema.parse({
        id,
        slug: id,
        type,
        firstName: fullName,
        lastName: "User",
        fullName,
        firstNameLower: fullName.toLowerCase(),
        lastNameLower: "user",
        fullNameLower: fullName.toLowerCase(),
        sortName: `user ${fullName.toLowerCase()}`,
        userUid,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      });

    await people.set("person-s1", makePerson("person-s1", "Student A", "student", studentA.uid));
    await people.set("person-admin", makePerson("person-admin", "Admin 1", "staff", adminUser.uid));
    await people.set(
      "person-unlinked",
      makePerson("person-unlinked", "No Account", "student", null),
    );

    const count = await emitDirectToPeople({
      personIds: ["person-s1", "person-admin", "person-unlinked"],
      type: "achievement.awarded",
      category: "achievement",
      title: "Dean's List",
      body: "You received the Dean's List award.",
      href: "/achievements",
      dedupeKey: "ach:deans-list",
    });
    expect(count).toBe(1);
    expect(emitted).toHaveLength(1);
    expect(emitted[0]?.rooms).toEqual([`user:${studentA.uid}`]);
  });

  it("markAllNotificationsRead preserves concurrent notifications, post-watermark readBroadcastEntries, and registeredEventIds", async () => {
    const db = await getDb();
    const origNow = db.now.bind(db);
    try {
      await trackEventRoomRegistration(studentA, "ev-keep-1");
      db.now = () => "2026-07-01T10:00:00.000Z";
      await emitDirectNotification({
        recipientUid: studentA.uid,
        type: "project.reviewed",
        category: "project",
        title: "Before watermark",
        body: "Should be marked read.",
        href: "/portal/projects/1",
        dedupeKey: "race-before",
      });
      db.now = () => "2026-07-01T10:00:05.000Z";
      await emitDirectNotification({
        recipientUid: studentA.uid,
        type: "project.featured",
        category: "project",
        title: "After watermark",
        body: "Arrived concurrently after markAll cutoff.",
        href: "/portal/projects/2",
        dedupeKey: "race-after",
      });
      // Self-authored / post-watermark read broadcast arriving at T2 > T1 must NOT be wiped
      await emitBroadcastNotification({
        targetRooms: [roleRoom("student")],
        excludeUid: studentA.uid,
        type: "news.published",
        category: "news",
        title: "Post-watermark excluded broadcast",
        body: "Should remain marked read for author.",
        href: "/portal/news/post-wm",
        dedupeKey: "race-bc-after",
      });

      await markAllNotificationsRead(studentA, "2026-07-01T10:00:01.000Z");

      const state = await getNotificationState(studentA);
      expect(state.directUnreadCount).toBe(1);
      expect(state.registeredEventIds).toEqual(["ev-keep-1"]);
      expect(state.readBroadcastIds).toHaveLength(1);
      expect(state.readBroadcastEntries).toHaveLength(1);

      const init = await getInitialNotifications(studentA, [roleRoom("student")], state);
      expect(init.unreadCount).toBe(1);
      expect(init.items.find((i) => i.title === "Before watermark")?.read).toBe(true);
      expect(init.items.find((i) => i.title === "After watermark")?.read).toBe(false);
    } finally {
      db.now = origNow;
    }
  });

  it("listNotificationsPage refills past excluded broadcasts authored by the viewer without truncating history", async () => {
    const db = await getDb();
    const origNow = db.now.bind(db);
    let tick = Date.parse("2026-07-02T10:00:00.000Z");
    db.now = () => new Date((tick += 1000)).toISOString();
    try {
      // 2 older notices from office
      for (let i = 1; i <= 2; i++) {
        await emitBroadcastNotification({
          targetRooms: [roleRoom("teacher")],
          type: "news.published",
          category: "news",
          title: `Office Notice ${i}`,
          body: "Published by office.",
          href: `/portal/news/office-${i}`,
          dedupeKey: `refill:office:${i}`,
        });
      }
      // 3 newer events published BY teacherUser (excluded for teacherUser)
      for (let i = 1; i <= 3; i++) {
        await emitBroadcastNotification({
          targetRooms: [roleRoom("teacher")],
          excludeUid: teacherUser.uid,
          type: "event.published",
          category: "event",
          title: `Teacher Event ${i}`,
          body: "Self authored.",
          href: `/portal/events/t-${i}`,
          dedupeKey: `refill:self:${i}`,
        });
      }

      const page = await listNotificationsPage(teacherUser, [roleRoom("teacher")], { limit: 2 });
      expect(page.items.map((i) => i.title)).toEqual(["Office Notice 2", "Office Notice 1"]);
    } finally {
      db.now = origNow;
    }
  });

  it("syncNotificationsSince sets truncated=true and caps items at 20 when >50 notifications were missed", async () => {
    const db = await getDb();
    const origNow = db.now.bind(db);
    let tick = Date.parse("2026-07-03T10:00:00.000Z");
    const watermark = new Date(tick).toISOString();
    db.now = () => new Date((tick += 1000)).toISOString();
    try {
      for (let i = 1; i <= 55; i++) {
        await emitDirectNotification({
          recipientUid: studentA.uid,
          type: "project.reviewed",
          category: "project",
          title: `Missed ${i}`,
          body: `Body ${i}`,
          href: `/portal/projects/${i}`,
          dedupeKey: `trunc:${i}`,
        });
      }
      const sync = await syncNotificationsSince(studentA, [roleRoom("student")], watermark);
      expect(sync.truncated).toBe(true);
      expect(sync.items).toHaveLength(20);
      expect(sync.items[0]?.title).toBe("Missed 55");
      expect(sync.unreadCount).toBe(55);
      expect(sync.nextCursor).toBeTruthy();

      // Paging with the returned nextCursor resumes directly at Missed 35 (zero skipped items)
      const nextPage = await listNotificationsPage(studentA, [roleRoom("student")], {
        limit: 5,
        cursor: sync.nextCursor,
      });
      expect(nextPage.items[0]?.title).toBe("Missed 35");
    } finally {
      db.now = origNow;
    }
  });

  it("caps readBroadcastIds at 100 and tracks/untracks registeredEventIds in resolveUserBroadcastRooms", async () => {
    const db = await getDb();
    const origNow = db.now.bind(db);
    let tick = Date.parse("2026-07-04T10:00:00.000Z");
    db.now = () => new Date((tick += 1000)).toISOString();
    try {
      for (let i = 1; i <= 105; i++) {
        await emitBroadcastNotification({
          targetRooms: [roleRoom("student")],
          type: "news.published",
          category: "news",
          title: `Notice ${i}`,
          body: `Body ${i}`,
          href: `/portal/news/n-${i}`,
          dedupeKey: `cap100:${i}`,
        });
      }
      const allBroadcasts = await db.collection(COLLECTIONS.broadcastNotifications).query({
        limit: 120,
      });
      for (const b of allBroadcasts) {
        await markNotificationRead(studentA, [roleRoom("student")], {
          id: b.id,
          scope: "broadcast",
        });
      }
      const state = await getNotificationState(studentA);
      expect(state.readBroadcastIds.length).toBeLessThanOrEqual(100);

      // Event room tracking without scanning events collection
      await trackEventRoomRegistration(studentA, "ev-999");
      const roomsWithEvent = await resolveUserBroadcastRooms({ ...studentA, role: "student" });
      expect(roomsWithEvent).toContain("event:ev-999");

      await untrackEventRoomRegistration(studentA, "ev-999");
      const roomsAfterCancel = await resolveUserBroadcastRooms({ ...studentA, role: "student" });
      expect(roomsAfterCancel).not.toContain("event:ev-999");
    } finally {
      db.now = origNow;
    }
  });

  it("seedDatabase seeds notifications strictly for demo-student, demo-alumni, demo-teacher and zero for demo-admin", async () => {
    const db = await getDb();
    await seedDatabase(db, { log: false });

    const states = db.collection(COLLECTIONS.notificationState);
    expect(await states.get("demo-student")).not.toBeNull();
    expect(await states.get("demo-alumni")).not.toBeNull();
    expect(await states.get("demo-teacher")).not.toBeNull();
    expect(await states.get("demo-admin")).toBeNull();
    expect(await states.get("demo-superadmin")).toBeNull();
    expect(await states.get("demo-masteradmin")).toBeNull();
  });

  it("computeUnreadCount ignores expired/purged readBroadcastEntries (>90d) so brand-new notices are never hidden", async () => {
    const db = await getDb();
    const origNow = db.now.bind(db);
    try {
      // January: 3 broadcasts published and read individually by studentA (never clicked Mark all read)
      db.now = () => "2026-01-15T10:00:00.000Z";
      for (let i = 1; i <= 3; i++) {
        await emitBroadcastNotification({
          targetRooms: [roleRoom("student")],
          type: "news.published",
          category: "news",
          title: `Jan Notice ${i}`,
          body: "Old notice.",
          href: `/portal/news/jan-${i}`,
          dedupeKey: `jan-exp-${i}`,
        });
      }
      const janBroadcasts = await db.collection(COLLECTIONS.broadcastNotifications).query();
      for (const b of janBroadcasts) {
        await markNotificationRead(studentA, [roleRoom("student")], {
          id: b.id,
          scope: "broadcast",
        });
      }
      expect(await computeUnreadCount(studentA, [roleRoom("student")])).toBe(0);

      // 95 days later: purge deletes the 3 expired Jan docs, then 2 brand-new April notices arrive
      for (const b of janBroadcasts) {
        await db.collection(COLLECTIONS.broadcastNotifications).delete(b.id);
      }
      db.now = () => "2026-04-20T10:00:00.000Z";
      for (let i = 1; i <= 2; i++) {
        await emitBroadcastNotification({
          targetRooms: [roleRoom("student")],
          type: "news.published",
          category: "news",
          title: `Apr Notice ${i}`,
          body: "Fresh notice.",
          href: `/portal/news/apr-${i}`,
          dedupeKey: `apr-fresh-${i}`,
        });
      }

      // Expired Jan entries must NOT subtract from the 2 brand-new April notices
      expect(await computeUnreadCount(studentA, [roleRoom("student")])).toBe(2);
    } finally {
      db.now = origNow;
    }
  });
});
