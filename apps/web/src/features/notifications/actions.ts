"use server";

import { notificationMarkReadInput, userRoom } from "@eee/schemas";

import { requireNotificationUser } from "@/lib/auth/guards";
import { safeAction } from "@/lib/errors/action-result";
import { getRealtimeBus } from "@/lib/realtime/hub";

import { markAllNotificationsRead, markNotificationRead } from "./notifications.repo";
import { resolveUserBroadcastRooms } from "./rooms";

/** Marks one notification read and syncs all other open devices/tabs via Socket.IO. */
export async function markNotificationReadAction(raw: unknown) {
  return safeAction("notifications.markRead", async () => {
    const user = await requireNotificationUser();
    const input = notificationMarkReadInput.parse(raw);
    const rooms = input.scope === "broadcast" ? await resolveUserBroadcastRooms(user) : [];
    const { changed } = await markNotificationRead(user, rooms, input);
    if (changed) {
      try {
        getRealtimeBus().emitToRooms([userRoom(user.uid)], "notification:read", {
          id: input.id,
          scope: input.scope,
        });
      } catch (err) {
        console.error("[notifications] failed to broadcast read sync", err);
      }
    }
    return { changed };
  });
}

/** Marks all notifications read for the current Student/Alumni/Teacher and syncs all devices/tabs. */
export async function markAllNotificationsReadAction() {
  return safeAction("notifications.markAllRead", async () => {
    const user = await requireNotificationUser();
    const { before } = await markAllNotificationsRead(user);
    try {
      getRealtimeBus().emitToRooms([userRoom(user.uid)], "notification:read_all", { before });
    } catch (err) {
      console.error("[notifications] failed to broadcast read_all sync", err);
    }
    return { before };
  });
}
