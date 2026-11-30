import "server-only";

import type { ServerToClientEvents } from "@eee/schemas";

export type ServerEventName = keyof ServerToClientEvents;
export type ServerEventPayload<K extends ServerEventName> = Parameters<ServerToClientEvents[K]>[0];

export interface RealtimeBus {
  emitToRooms<K extends ServerEventName>(
    rooms: string[],
    event: K,
    payload: ServerEventPayload<K>,
    opts?: { excludeUid?: string | null },
  ): void;
  joinRoomForUser(uid: string, room: string): void;
  leaveRoomForUser(uid: string, room: string): void;
  revokeUserSockets(uid: string, reason: "logout" | "suspended" | "revoked" | "expired"): void;
  notifyRoleChanged(uid: string, nextRole: string): void;
}

const noopBus: RealtimeBus = {
  emitToRooms() {},
  joinRoomForUser() {},
  leaveRoomForUser() {},
  revokeUserSockets() {},
  notifyRoleChanged() {},
};

declare global {
  var __eeeRealtimeBus: RealtimeBus | undefined;
}

/** Register the active Socket.IO transport (called by `server.ts` or unit tests). */
export function setRealtimeBus(bus: RealtimeBus | null) {
  globalThis.__eeeRealtimeBus = bus ?? undefined;
}

/** Returns the active Socket.IO transport, or a safe no-op when running without sockets. */
export function getRealtimeBus(): RealtimeBus {
  return globalThis.__eeeRealtimeBus ?? noopBus;
}
