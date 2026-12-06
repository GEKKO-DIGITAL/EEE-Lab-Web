// @vitest-environment node
import { createServer, type Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import { io as ioClient, type Socket as ClientSocket } from "socket.io-client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  audienceToRoleRooms,
  COLLECTIONS,
  eventRoom,
  type ClientToServerEvents,
  type NotificationDTO,
  type ServerToClientEvents,
  type User,
} from "@eee/schemas";

import { emitBroadcastNotification, emitDirectNotification } from "@/features/notifications/emit";
import { signSession } from "@/lib/auth/token";
import { getDb } from "@/lib/db";
import { getRealtimeBus } from "@/lib/realtime/hub";
import {
  attachSocketServer,
  isAllowedSocketOrigin,
  parseCookieValue,
  REALTIME_SOCKET_PATH,
} from "@/lib/realtime/socket-server";

const TEST_SECRET = "realtime-test-secret-with-at-least-forty-eight-bytes-0001";
const COOKIE_NAME = "eee_session";

type TypedClient = ClientSocket<ServerToClientEvents, ClientToServerEvents>;

function makeUser(overrides: Partial<User> & { uid: string; role: User["role"] }): User {
  return {
    tenantId: "eee",
    email: `${overrides.uid}@eee.test`,
    emailVerified: true,
    displayName: overrides.displayName ?? overrides.uid,
    photoURL: null,
    status: overrides.status ?? "active",
    personId: null,
    providers: ["password"],
    requestedRole: null,
    requestedStudentId: null,
    requestedBatch: null,
    requestedGraduationYear: null,
    note: null,
    proof: null,
    sessionVersion: overrides.sessionVersion ?? 1,
    lastLoginAt: "2026-01-01T00:00:00.000Z",
    approvedAt: "2026-01-01T00:00:00.000Z",
    approvedBy: "admin",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

async function sessionCookie(
  user: User,
  opts: { svOverride?: number; maxAgeSeconds?: number } = {},
) {
  const token = await signSession(
    {
      uid: user.uid,
      email: user.email,
      name: user.displayName,
      picture: null,
      role: user.role,
      status: user.status,
      personId: user.personId,
      sv: opts.svOverride ?? user.sessionVersion,
      rv: Math.floor(Date.now() / 1000),
    },
    TEST_SECRET,
    opts.maxAgeSeconds ?? 3600,
  );
  return `${COOKIE_NAME}=${token}`;
}

/** Resolves IMMEDIATELY on `connect` (no artificial delay) to prove listeners & rooms are ready. */
function connectClient(
  baseUrl: string,
  opts: { cookie?: string; origin?: string; auth?: Record<string, unknown> } = {},
): Promise<TypedClient> {
  return new Promise((resolve, reject) => {
    const client: TypedClient = ioClient(baseUrl, {
      path: REALTIME_SOCKET_PATH,
      transports: ["websocket"],
      reconnection: false,
      auth: opts.auth,
      extraHeaders: {
        ...(opts.cookie ? { cookie: opts.cookie } : {}),
        ...(opts.origin !== undefined ? { origin: opts.origin } : { origin: baseUrl }),
      },
    });
    const timer = setTimeout(() => {
      client.close();
      reject(new Error("connect_timeout"));
    }, 5000);
    client.once("connect", () => {
      clearTimeout(timer);
      resolve(client);
    });
    client.once("connect_error", (err) => {
      clearTimeout(timer);
      client.close();
      reject(err);
    });
  });
}

describe("Socket.IO realtime server — auth, isolation, push, sync & lifecycle", () => {
  let httpServer: HttpServer;
  let baseUrl: string;
  let closeSocket: () => Promise<void>;
  const openClients: TypedClient[] = [];

  let student: User;
  let alumni: User;
  let teacher: User;
  let admin: User;
  let superadmin: User;
  let masteradmin: User;
  let pending: User;
  let suspended: User;

  beforeEach(async () => {
    globalThis.__eeeMemoryDb = undefined;
    globalThis.__eeeMemorySeeded = undefined;

    const db = await getDb();
    for (const colName of [
      COLLECTIONS.userNotifications,
      COLLECTIONS.broadcastNotifications,
      COLLECTIONS.notificationState,
    ]) {
      const existing = await db.collection(colName).query();
      for (const row of existing) await db.collection(colName).delete(row.id);
    }

    const users = db.collection<User & { id: string }>(COLLECTIONS.users);
    student = makeUser({ uid: "rt-student", role: "student", displayName: "Student One" });
    alumni = makeUser({ uid: "rt-alumni", role: "alumni", displayName: "Alumni One" });
    teacher = makeUser({ uid: "rt-teacher", role: "teacher", displayName: "Teacher One" });
    admin = makeUser({ uid: "rt-admin", role: "admin", displayName: "Admin One" });
    superadmin = makeUser({ uid: "rt-superadmin", role: "superadmin", displayName: "Super Admin" });
    masteradmin = makeUser({
      uid: "rt-masteradmin",
      role: "masteradmin",
      displayName: "Master Admin",
    });
    pending = makeUser({ uid: "rt-pending", role: "pending", status: "pending" });
    suspended = makeUser({ uid: "rt-suspended", role: "student", status: "suspended" });

    for (const u of [
      student,
      alumni,
      teacher,
      admin,
      superadmin,
      masteradmin,
      pending,
      suspended,
    ]) {
      await users.set(u.uid, { ...u, id: u.uid });
    }

    httpServer = createServer();
    await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", () => resolve()));
    const { port } = httpServer.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}`;

    const attached = await attachSocketServer(httpServer, {
      allowedOrigin: baseUrl,
      cookieName: COOKIE_NAME,
      sessionSecret: TEST_SECRET,
      skipRateLimit: true,
      recheckIntervalMs: 120,
    });
    closeSocket = attached.close;
  });

  afterEach(async () => {
    for (const c of openClients.splice(0)) c.close();
    await closeSocket();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  });

  it("rejects anonymous, cross-origin, stale sessionVersion, suspended, pending, and admin handshakes", async () => {
    await expect(connectClient(baseUrl)).rejects.toThrow("unauthenticated");
    await expect(
      connectClient(baseUrl, {
        cookie: await sessionCookie(student),
        origin: "https://evil.example.com",
      }),
    ).rejects.toThrow();
    await expect(
      connectClient(baseUrl, { cookie: await sessionCookie(student, { svOverride: 999 }) }),
    ).rejects.toThrow("session_revoked");
    await expect(
      connectClient(baseUrl, { cookie: await sessionCookie(suspended) }),
    ).rejects.toThrow("suspended");
    await expect(connectClient(baseUrl, { cookie: await sessionCookie(pending) })).rejects.toThrow(
      "forbidden",
    );
    // Admin, Superadmin, and Masteradmin are strictly excluded from the notification socket!
    for (const staff of [admin, superadmin, masteradmin]) {
      await expect(connectClient(baseUrl, { cookie: await sessionCookie(staff) })).rejects.toThrow(
        "forbidden",
      );
    }
  });

  it("parses cookie headers and validates socket origins safely across edge cases", () => {
    expect(parseCookieValue(undefined, "eee_session")).toBeNull();
    expect(parseCookieValue("a=1; eee_session=tok%2B123; b=2", "eee_session")).toBe("tok+123");
    expect(parseCookieValue("eee_session=%ZZmalformed", "eee_session")).toBe("%ZZmalformed");

    expect(isAllowedSocketOrigin("https://eee.example.com", "https://eee.example.com")).toBe(true);
    expect(isAllowedSocketOrigin("https://evil.example.com", "https://eee.example.com")).toBe(
      false,
    );
    expect(isAllowedSocketOrigin(undefined, "http://localhost:3000", "localhost:3000")).toBe(true);
    expect(isAllowedSocketOrigin(undefined, "http://localhost:3000", "evil.example.com")).toBe(
      false,
    );
    expect(isAllowedSocketOrigin("not-a-url", "https://eee.example.com")).toBe(false);
  });

  it("pushes live direct & role-isolated broadcast notifications to Student, Alumni, and Teacher", async () => {
    const cStudent = await connectClient(baseUrl, {
      cookie: await sessionCookie(student),
      auth: { role: "alumni", uid: alumni.uid },
    });
    const cAlumni = await connectClient(baseUrl, { cookie: await sessionCookie(alumni) });
    const cTeacher = await connectClient(baseUrl, { cookie: await sessionCookie(teacher) });
    openClients.push(cStudent, cAlumni, cTeacher);

    const studentGot: NotificationDTO[] = [];
    const alumniGot: NotificationDTO[] = [];
    const teacherGot: NotificationDTO[] = [];
    cStudent.on("notification:new", ({ item }) => studentGot.push(item));
    cAlumni.on("notification:new", ({ item }) => alumniGot.push(item));
    cTeacher.on("notification:new", ({ item }) => teacherGot.push(item));

    await emitBroadcastNotification({
      targetRooms: audienceToRoleRooms("alumni"),
      type: "news.published",
      category: "news",
      title: "Alumni Summit",
      body: "Annual alumni summit opens next week.",
      href: "/portal/news/alumni-summit",
      dedupeKey: "rt:alumni-summit",
    });

    await emitDirectNotification({
      recipientUid: student.uid,
      type: "project.reviewed",
      category: "project",
      title: "Changes requested",
      body: "Please expand the simulation section.",
      href: "/portal/projects/proj-9",
      dedupeKey: "rt:proj-9",
    });

    await new Promise((r) => setTimeout(r, 60));

    expect(studentGot.map((i) => i.title)).toEqual(["Changes requested"]);
    expect(alumniGot.map((i) => i.title)).toEqual(["Alumni Summit"]);
    expect(teacherGot.map((i) => i.title)).toEqual(["Alumni Summit"]);
  });

  it("answers immediate notification:sync on connect without race and syncs mark_read across tabs", async () => {
    const c1 = await connectClient(baseUrl, { cookie: await sessionCookie(student) });
    const c2 = await connectClient(baseUrl, { cookie: await sessionCookie(student) });
    openClients.push(c1, c2);

    const beforeDisconnect = new Date().toISOString();
    c1.disconnect();
    await new Promise((r) => setTimeout(r, 30));

    await emitDirectNotification({
      recipientUid: student.uid,
      type: "graduation.extend_approved",
      category: "graduation",
      title: "Extension Approved",
      body: "Expected graduation updated to 2027.",
      href: "/portal/profile",
      dedupeKey: "rt:sync-1",
    });

    // Reconnect and emit notification:sync IMMEDIATELY (no delay!) to prove zero race window.
    const c1Reconnected = await connectClient(baseUrl, { cookie: await sessionCookie(student) });
    openClients.push(c1Reconnected);

    const syncRes = await new Promise<{
      ok: boolean;
      items?: NotificationDTO[];
      unreadCount?: number;
    }>((resolve) => {
      c1Reconnected.emit("notification:sync", { since: beforeDisconnect }, (res) => resolve(res));
    });

    expect(syncRes.ok).toBe(true);
    expect(syncRes.items?.map((i) => i.title)).toEqual(["Extension Approved"]);
    expect(syncRes.unreadCount).toBe(1);

    // Mark read on c1Reconnected -> c2 receives notification:read immediately
    const readSyncedOnC2 = new Promise<{ id: string; scope: string }>((resolve) => {
      c2.once("notification:read", resolve);
    });
    const targetId = syncRes.items![0]!.id;
    const markAck = await new Promise<{ ok: boolean }>((resolve) => {
      c1Reconnected.emit("notification:mark_read", { id: targetId, scope: "direct" }, resolve);
    });
    expect(markAck.ok).toBe(true);
    expect(await readSyncedOnC2).toEqual({ id: targetId, scope: "direct" });
  });

  it("dynamically routes event:<id> updates via joinRoomForUser and stops after leaveRoomForUser", async () => {
    const cStudent = await connectClient(baseUrl, { cookie: await sessionCookie(student) });
    openClients.push(cStudent);
    const got: NotificationDTO[] = [];
    cStudent.on("notification:new", ({ item }) => got.push(item));

    getRealtimeBus().joinRoomForUser(student.uid, eventRoom("ev-live-1"));
    await new Promise((r) => setTimeout(r, 30));

    await emitBroadcastNotification({
      targetRooms: [eventRoom("ev-live-1")],
      type: "event.updated",
      category: "event",
      title: "Room moved to 405",
      body: "Location updated.",
      href: "/portal/events/ev-live-1",
      dedupeKey: "rt:ev-update-1",
    });
    await new Promise((r) => setTimeout(r, 50));
    expect(got.map((i) => i.title)).toEqual(["Room moved to 405"]);

    getRealtimeBus().leaveRoomForUser(student.uid, eventRoom("ev-live-1"));
    await new Promise((r) => setTimeout(r, 30));

    await emitBroadcastNotification({
      targetRooms: [eventRoom("ev-live-1")],
      type: "event.cancelled",
      category: "event",
      title: "Should not arrive after leave",
      body: "Cancelled.",
      href: "/portal/events",
      dedupeKey: "rt:ev-cancel-1",
    });
    await new Promise((r) => setTimeout(r, 50));
    expect(got).toHaveLength(1);
  });

  it("disconnects connected socket with reason expired when JWT exp passes", async () => {
    const cStudent = await connectClient(baseUrl, {
      // 2s, not 1s: on a slow CI runner a 1s token can expire before the handshake finishes.
      cookie: await sessionCookie(student, { maxAgeSeconds: 2 }),
    });
    openClients.push(cStudent);

    const revoked = new Promise<{ reason: string }>((resolve) => {
      cStudent.once("session:revoked", resolve);
    });
    const disconnected = new Promise<void>((resolve) => {
      cStudent.once("disconnect", () => resolve());
    });

    // Wait slightly past the JWT expiry + 120ms recheck interval
    expect(await revoked).toEqual({ reason: "expired" });
    await disconnected;
  });

  it("notifies and disconnects sockets on role change and session revocation", async () => {
    const cStudent = await connectClient(baseUrl, { cookie: await sessionCookie(student) });
    const cTeacher = await connectClient(baseUrl, { cookie: await sessionCookie(teacher) });
    openClients.push(cStudent, cTeacher);

    const roleChanged = new Promise<{ nextRole: string }>((resolve) => {
      cStudent.once("session:role_changed", resolve);
    });
    const studentDisconnected = new Promise<void>((resolve) => {
      cStudent.once("disconnect", () => resolve());
    });

    getRealtimeBus().notifyRoleChanged(student.uid, "alumni");
    expect(await roleChanged).toEqual({ nextRole: "alumni" });
    await studentDisconnected;

    const revoked = new Promise<{ reason: string }>((resolve) => {
      cTeacher.once("session:revoked", resolve);
    });
    const teacherDisconnected = new Promise<void>((resolve) => {
      cTeacher.once("disconnect", () => resolve());
    });

    getRealtimeBus().revokeUserSockets(teacher.uid, "suspended");
    expect(await revoked).toEqual({ reason: "suspended" });
    await teacherDisconnected;
  });

  it("enforces per-UID handshake rate limit without locking out another user on the same campus IP", async () => {
    // Attach a rate-limited instance on an ephemeral port
    const rlServer = createServer();
    await new Promise<void>((resolve) => rlServer.listen(0, "127.0.0.1", () => resolve()));
    const { port } = rlServer.address() as AddressInfo;
    const rlUrl = `http://127.0.0.1:${port}`;
    const rlAttached = await attachSocketServer(rlServer, {
      allowedOrigin: rlUrl,
      cookieName: COOKIE_NAME,
      sessionSecret: TEST_SECRET,
      skipRateLimit: false,
    });
    try {
      const studentCookie = await sessionCookie(student);
      // 30 connects succeed; 31st for same UID hits `realtime` bucket (30/1m)
      for (let i = 0; i < 30; i++) {
        const c = await connectClient(rlUrl, { cookie: studentCookie });
        c.close();
      }
      await expect(connectClient(rlUrl, { cookie: studentCookie })).rejects.toThrow("rate_limited");

      // Another student/alumni on the SAME loopback campus IP still connects cleanly (< 120 IP cap)
      const cAlumni = await connectClient(rlUrl, { cookie: await sessionCookie(alumni) });
      cAlumni.close();
    } finally {
      await rlAttached.close();
      await new Promise<void>((resolve) => rlServer.close(() => resolve()));
    }
  });

  it("validates socket payloads, blocks IDOR mark_read, syncs mark_all_read, and rate-limits post-handshake floods", async () => {
    const c1 = await connectClient(baseUrl, { cookie: await sessionCookie(student) });
    const c2 = await connectClient(baseUrl, { cookie: await sessionCookie(student) });
    openClients.push(c1, c2);

    // Invalid since -> validation error
    const badSync = await new Promise<{ ok: boolean; code?: string }>((resolve) => {
      c1.emit("notification:sync", { since: "not-an-iso-date" }, resolve);
    });
    expect(badSync).toEqual({ ok: false, code: "validation" });

    // IDOR mark_read on another user's direct notification -> ok: false
    await emitDirectNotification({
      recipientUid: alumni.uid,
      type: "project.featured",
      category: "project",
      title: "Alumni private",
      body: "Not for student.",
      href: "/portal/projects/1",
      dedupeKey: "rt:idor-alumni",
    });
    const db = await getDb();
    const alumniNotifs = await db.collection(COLLECTIONS.userNotifications).query({
      where: [["recipientUid", "==", alumni.uid]],
    });
    const idorAck = await new Promise<{ ok: boolean }>((resolve) => {
      c1.emit("notification:mark_read", { id: alumniNotifs[0]!.id, scope: "direct" }, resolve);
    });
    expect(idorAck.ok).toBe(false);

    // mark_all_read over socket broadcasts notification:read_all to sibling socket
    const readAllOnC2 = new Promise<{ before: string }>((resolve) => {
      c2.once("notification:read_all", resolve);
    });
    const markAllAck = await new Promise<{ ok: boolean; before?: string }>((resolve) => {
      c1.emit("notification:mark_all_read", resolve);
    });
    expect(markAllAck.ok).toBe(true);
    expect((await readAllOnC2).before).toBe(markAllAck.before);

    // Dedicated server with tight eventRateLimit=2 and maxSocketsPerUser=2 proves:
    // (1) 3rd concurrent socket for same UID is rejected with "too_many_connections"
    // (2) event throttle is shared per UID across multiple open sockets
    const floodServer = createServer();
    await new Promise<void>((resolve) => floodServer.listen(0, "127.0.0.1", () => resolve()));
    const { port } = floodServer.address() as AddressInfo;
    const floodUrl = `http://127.0.0.1:${port}`;
    const floodAttached = await attachSocketServer(floodServer, {
      allowedOrigin: floodUrl,
      cookieName: COOKIE_NAME,
      sessionSecret: TEST_SECRET,
      skipRateLimit: true,
      eventRateLimit: 2,
      maxSocketsPerUser: 2,
    });
    try {
      const cookie = await sessionCookie(student);
      const cFloodA = await connectClient(floodUrl, { cookie });
      const cFloodB = await connectClient(floodUrl, { cookie });
      openClients.push(cFloodA, cFloodB);

      // 3rd concurrent socket for same UID hits maxSocketsPerUser cap
      await expect(connectClient(floodUrl, { cookie })).rejects.toThrow("too_many_connections");

      // Another user is unaffected by student's connection cap
      const cOther = await connectClient(floodUrl, { cookie: await sessionCookie(alumni) });
      cOther.close();

      // 2 events on socket A exhaust the shared per-UID window -> 1st event on socket B is rate_limited
      const iso = "2026-01-01T00:00:00.000Z";
      const r1 = await new Promise<{ ok: boolean }>((r) =>
        cFloodA.emit("notification:sync", { since: iso }, r),
      );
      const r2 = await new Promise<{ ok: boolean }>((r) =>
        cFloodA.emit("notification:sync", { since: iso }, r),
      );
      const r3 = await new Promise<{ ok: boolean; code?: string }>((r) =>
        cFloodB.emit("notification:sync", { since: iso }, r),
      );
      expect(r1.ok).toBe(true);
      expect(r2.ok).toBe(true);
      expect(r3).toEqual({ ok: false, code: "rate_limited" });
    } finally {
      await floodAttached.close();
      await new Promise<void>((resolve) => floodServer.close(() => resolve()));
    }
  });

  it("periodic recheck disconnects sockets on mid-session suspension, sessionVersion bump, or admin promotion", async () => {
    const db = await getDb();
    const users = db.collection<User & { id: string }>(COLLECTIONS.users);

    // 1. Mid-session suspension -> session:revoked { reason: "suspended" }
    const cSusp = await connectClient(baseUrl, { cookie: await sessionCookie(student) });
    openClients.push(cSusp);
    const suspEvent = new Promise<{ reason: string }>((resolve) => {
      cSusp.once("session:revoked", resolve);
    });
    await users.update(student.uid, { status: "suspended" });
    expect(await suspEvent).toEqual({ reason: "suspended" });

    // 2. Same-role sessionVersion bump -> session:revoked { reason: "revoked" }
    const cRev = await connectClient(baseUrl, { cookie: await sessionCookie(alumni) });
    openClients.push(cRev);
    const revEvent = new Promise<{ reason: string }>((resolve) => {
      cRev.once("session:revoked", resolve);
    });
    await users.update(alumni.uid, { sessionVersion: alumni.sessionVersion + 1 });
    expect(await revEvent).toEqual({ reason: "revoked" });

    // 3. Promotion to admin -> session:role_changed { nextRole: "admin" }
    const cProm = await connectClient(baseUrl, { cookie: await sessionCookie(teacher) });
    openClients.push(cProm);
    const promEvent = new Promise<{ nextRole: string }>((resolve) => {
      cProm.once("session:role_changed", resolve);
    });
    await users.update(teacher.uid, { role: "admin" });
    expect(await promEvent).toEqual({ nextRole: "admin" });
  });
});
