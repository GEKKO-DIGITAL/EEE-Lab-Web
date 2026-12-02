import "server-only";

import type { Server as HttpServer } from "node:http";
import { Server as SocketIOServer, type Socket } from "socket.io";

import {
  isNotificationRole,
  notificationMarkReadInput,
  notificationSyncInput,
  userRoom,
  type ClientToServerEvents,
  type NotificationRole,
  type ServerToClientEvents,
} from "@eee/schemas";

import { env } from "@/env";
import { getUserByUid } from "@/features/auth/users.repo";
import {
  markAllNotificationsRead,
  markNotificationRead,
  syncNotificationsSince,
} from "@/features/notifications/notifications.repo";
import { resolveUserBroadcastRooms } from "@/features/notifications/rooms";
import { verifySession } from "@/lib/auth/token";
import { assertRateLimit } from "@/lib/security/rate-limit";

import { setRealtimeBus, type RealtimeBus } from "./hub";

export const REALTIME_SOCKET_PATH = "/api/realtime";
export const MAX_SOCKET_PAYLOAD_BYTES = 16_384;
const SESSION_RECHECK_INTERVAL_MS = 15 * 60 * 1000;
const DEFAULT_SOCKET_EVENT_LIMIT = 30;
const SOCKET_EVENT_WINDOW_MS = 60_000;
const DEFAULT_MAX_SOCKETS_PER_USER = 10;

export type SocketAuthData = {
  uid: string;
  role: NotificationRole;
  personId: string | null;
  sv: number;
  exp: number | null;
  createdAt: string;
  broadcastRooms: string[];
};

export type TypedSocketServer = SocketIOServer<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketAuthData
>;

export type TypedSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketAuthData
>;

export function parseCookieValue(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      const val = part.slice(idx + 1).trim();
      try {
        return decodeURIComponent(val);
      } catch {
        return val;
      }
    }
  }
  return null;
}

export function isAllowedSocketOrigin(
  originHeader: string | undefined,
  allowedSiteUrl: string,
  hostHeader?: string,
): boolean {
  let allowedOrigin: string;
  try {
    allowedOrigin = new URL(allowedSiteUrl).origin;
  } catch {
    return false;
  }

  if (!originHeader) {
    // Same-origin non-browser clients in test/dev may omit Origin only when Host matches.
    if (!hostHeader) return false;
    try {
      return new URL(allowedSiteUrl).host === hostHeader;
    } catch {
      return false;
    }
  }

  try {
    return new URL(originHeader).origin === allowedOrigin;
  } catch {
    return false;
  }
}

function handshakeIp(socket: TypedSocket): string {
  const fwd = socket.handshake.headers["x-forwarded-for"];
  const first = Array.isArray(fwd) ? fwd[0] : fwd?.split(",")[0];
  return first?.trim() || socket.handshake.address || "anonymous";
}

export type AttachSocketOptions = {
  allowedOrigin?: string;
  cookieName?: string;
  sessionSecret?: string;
  skipRateLimit?: boolean;
  recheckIntervalMs?: number;
  /** Max client->server socket events per 60s per user across all open sockets (default 30). */
  eventRateLimit?: number;
  /** Max concurrent open sockets per user (default 10). */
  maxSocketsPerUser?: number;
};

/**
 * Attaches the authenticated Socket.IO notification server to the shared Node HTTP server.
 * Strictly allows Student, Alumni, and Teacher roles only — Admin/Staff and Pending are rejected.
 */
export async function attachSocketServer(
  httpServer: HttpServer,
  opts: AttachSocketOptions = {},
): Promise<{ io: TypedSocketServer; close: () => Promise<void> }> {
  const allowedOrigin = opts.allowedOrigin ?? env.NEXT_PUBLIC_SITE_URL;
  const cookieName = opts.cookieName ?? env.SESSION_COOKIE_NAME;
  const sessionSecret = opts.sessionSecret ?? env.SESSION_SECRET;
  const recheckIntervalMs = opts.recheckIntervalMs ?? SESSION_RECHECK_INTERVAL_MS;
  const eventRateLimit = opts.eventRateLimit ?? DEFAULT_SOCKET_EVENT_LIMIT;
  const maxSocketsPerUser = opts.maxSocketsPerUser ?? DEFAULT_MAX_SOCKETS_PER_USER;

  // Per-UID sliding-window throttle shared across all sockets owned by the same user.
  const userEventTimestamps = new Map<string, number[]>();
  const allowUserEvent = (uid: string): boolean => {
    if (eventRateLimit <= 0) return true;
    const now = Date.now();
    const list = userEventTimestamps.get(uid) ?? [];
    while (list.length > 0 && now - list[0]! >= SOCKET_EVENT_WINDOW_MS) {
      list.shift();
    }
    if (list.length >= eventRateLimit) {
      userEventTimestamps.set(uid, list);
      return false;
    }
    list.push(now);
    userEventTimestamps.set(uid, list);
    if (userEventTimestamps.size > 10_000) userEventTimestamps.clear();
    return true;
  };

  const io: TypedSocketServer = new SocketIOServer(httpServer, {
    path: REALTIME_SOCKET_PATH,
    transports: ["websocket"],
    maxHttpBufferSize: MAX_SOCKET_PAYLOAD_BYTES,
    pingInterval: 25_000,
    pingTimeout: 20_000,
    serveClient: false,
    destroyUpgrade: false,
    cors: {
      origin: (origin, cb) => {
        if (!origin || isAllowedSocketOrigin(origin, allowedOrigin)) {
          cb(null, true);
        } else {
          cb(new Error("Origin not allowed"));
        }
      },
      credentials: true,
    },
  });

  // Server-side handshake auth, role check, and room resolution run BEFORE `connect` fires
  // on the client, so listeners and rooms are guaranteed ready on the very first frame.
  io.use(async (socket, next) => {
    try {
      const origin = socket.handshake.headers.origin;
      const host = socket.handshake.headers.host;
      if (!isAllowedSocketOrigin(origin, allowedOrigin, host)) {
        return next(new Error("forbidden_origin"));
      }

      if (!opts.skipRateLimit) {
        try {
          await assertRateLimit("realtimeIp", handshakeIp(socket));
        } catch {
          return next(new Error("rate_limited"));
        }
      }

      const token = parseCookieValue(socket.handshake.headers.cookie, cookieName);
      if (!token) return next(new Error("unauthenticated"));

      const claims = await verifySession(token, sessionSecret);
      if (!claims) return next(new Error("unauthenticated"));

      if (!opts.skipRateLimit) {
        try {
          await assertRateLimit("realtime", claims.uid);
        } catch {
          return next(new Error("rate_limited"));
        }
      }

      const user = await getUserByUid(claims.uid);
      if (!user) return next(new Error("unauthenticated"));
      if (user.status === "suspended" || user.status === "rejected") {
        return next(new Error("suspended"));
      }
      if (user.sessionVersion !== claims.sv) {
        return next(new Error("session_revoked"));
      }
      // Strictly Student, Alumni, and Teacher — Admin/Staff and Pending are excluded.
      if (user.status !== "active" || !isNotificationRole(user.role)) {
        return next(new Error("forbidden"));
      }

      if (maxSocketsPerUser > 0) {
        const existingSockets = await io.in(userRoom(user.uid)).fetchSockets();
        if (existingSockets.length >= maxSocketsPerUser) {
          return next(new Error("too_many_connections"));
        }
      }

      const broadcastRooms = await resolveUserBroadcastRooms({
        ...user,
        role: user.role,
      });

      socket.data = {
        uid: user.uid,
        role: user.role,
        personId: user.personId,
        sv: user.sessionVersion,
        exp: claims.exp ?? null,
        createdAt: user.createdAt,
        broadcastRooms,
      };
      return next();
    } catch (err) {
      console.error("[realtime] handshake error", err);
      return next(new Error("internal_error"));
    }
  });

  // Synchronous connection handler: rooms joined + disconnect & event handlers bound immediately
  // so there is zero race window for leaked intervals or dropped initial `notification:sync`.
  io.on("connection", (socket) => {
    const { uid, role, broadcastRooms } = socket.data;
    void socket.join([userRoom(uid), ...broadcastRooms]);

    let recheckTimer: ReturnType<typeof setInterval> | null = null;
    socket.on("disconnect", () => {
      if (recheckTimer) {
        clearInterval(recheckTimer);
        recheckTimer = null;
      }
      // Clean up stale throttle buckets once the user has no remaining open sockets.
      const roomSockets = io.sockets.adapter.rooms.get(userRoom(uid));
      if (!roomSockets || roomSockets.size === 0) {
        const list = userEventTimestamps.get(uid);
        const now = Date.now();
        if (list && list.every((t) => now - t >= SOCKET_EVENT_WINDOW_MS)) {
          userEventTimestamps.delete(uid);
        }
      }
    });

    if (!socket.connected) return;

    recheckTimer = setInterval(async () => {
      try {
        if (socket.data.exp !== null && Math.floor(Date.now() / 1000) >= socket.data.exp) {
          socket.emit("session:revoked", { reason: "expired" });
          socket.disconnect(true);
          return;
        }
        const live = await getUserByUid(uid);
        if (!live || live.status === "suspended" || live.status === "rejected") {
          socket.emit("session:revoked", { reason: "suspended" });
          socket.disconnect(true);
          return;
        }
        if (live.sessionVersion !== socket.data.sv) {
          if (live.role !== role) {
            socket.emit("session:role_changed", { nextRole: live.role });
          } else {
            socket.emit("session:revoked", { reason: "revoked" });
          }
          socket.disconnect(true);
          return;
        }
        if (!isNotificationRole(live.role) || live.role !== role) {
          socket.emit("session:role_changed", { nextRole: live.role });
          socket.disconnect(true);
        }
      } catch (err) {
        console.error("[realtime] periodic session recheck failed", err);
      }
    }, recheckIntervalMs);
    recheckTimer.unref();

    // Delta catch-up after boot gap, leadership takeover, or disconnect (zero full-list polling).
    socket.on("notification:sync", async (raw, ack) => {
      if (typeof ack !== "function") return;
      if (!allowUserEvent(socket.data.uid)) {
        ack({ ok: false, code: "rate_limited" });
        return;
      }
      try {
        const parsed = notificationSyncInput.safeParse(raw);
        if (!parsed.success) {
          ack({ ok: false, code: "validation" });
          return;
        }
        const delta = await syncNotificationsSince(
          { uid: socket.data.uid, createdAt: socket.data.createdAt },
          socket.data.broadcastRooms,
          parsed.data.since,
        );
        ack({ ok: true, ...delta });
      } catch (err) {
        console.error("[realtime] sync failed", err);
        ack({ ok: false, code: "internal" });
      }
    });

    socket.on("notification:mark_read", async (raw, ack) => {
      const done = typeof ack === "function" ? ack : () => {};
      if (!allowUserEvent(socket.data.uid)) {
        done({ ok: false });
        return;
      }
      try {
        const parsed = notificationMarkReadInput.safeParse(raw);
        if (!parsed.success) {
          done({ ok: false });
          return;
        }
        const { changed } = await markNotificationRead(
          { uid: socket.data.uid, createdAt: socket.data.createdAt },
          socket.data.broadcastRooms,
          parsed.data,
        );
        if (changed) {
          io.to(userRoom(socket.data.uid)).emit("notification:read", parsed.data);
        }
        done({ ok: true });
      } catch (err) {
        console.error("[realtime] mark_read failed", err);
        done({ ok: false });
      }
    });

    socket.on("notification:mark_all_read", async (ack) => {
      const done = typeof ack === "function" ? ack : () => {};
      if (!allowUserEvent(socket.data.uid)) {
        done({ ok: false });
        return;
      }
      try {
        const { before } = await markAllNotificationsRead({
          uid: socket.data.uid,
          createdAt: socket.data.createdAt,
        });
        io.to(userRoom(socket.data.uid)).emit("notification:read_all", { before });
        done({ ok: true, before });
      } catch (err) {
        console.error("[realtime] mark_all_read failed", err);
        done({ ok: false });
      }
    });
  });

  const bus: RealtimeBus = {
    emitToRooms(rooms, event, payload, emitOpts) {
      if (rooms.length === 0) return;
      let broadcaster = io.to(rooms);
      if (emitOpts?.excludeUid) {
        broadcaster = broadcaster.except(userRoom(emitOpts.excludeUid));
      }
      (broadcaster as unknown as { emit: (ev: string, data: unknown) => void }).emit(
        event,
        payload,
      );
    },
    joinRoomForUser(uid, room) {
      void io.in(userRoom(uid)).socketsJoin(room);
      void io
        .in(userRoom(uid))
        .fetchSockets()
        .then((sockets) => {
          for (const s of sockets) {
            if (!s.data.broadcastRooms.includes(room)) {
              s.data.broadcastRooms = [...s.data.broadcastRooms, room];
            }
          }
        })
        .catch((err) => console.error("[realtime] failed to add room to socket state", err));
    },
    leaveRoomForUser(uid, room) {
      void io.in(userRoom(uid)).socketsLeave(room);
      void io
        .in(userRoom(uid))
        .fetchSockets()
        .then((sockets) => {
          for (const s of sockets) {
            s.data.broadcastRooms = s.data.broadcastRooms.filter((r) => r !== room);
          }
        })
        .catch((err) => console.error("[realtime] failed to remove room from socket state", err));
    },
    revokeUserSockets(uid, reason) {
      io.to(userRoom(uid)).emit("session:revoked", { reason });
      io.in(userRoom(uid)).disconnectSockets(true);
    },
    notifyRoleChanged(uid, nextRole) {
      io.to(userRoom(uid)).emit("session:role_changed", { nextRole });
      void io.in(userRoom(uid)).socketsLeave(["role:student", "role:alumni", "role:teacher"]);
      io.in(userRoom(uid)).disconnectSockets(true);
    },
  };

  setRealtimeBus(bus);

  const close = async () => {
    setRealtimeBus(null);
    await new Promise<void>((resolve) => {
      io.close(() => resolve());
    });
  };

  return { io, close };
}
