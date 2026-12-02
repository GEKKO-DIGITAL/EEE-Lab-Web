import "server-only";

import {
  isNotificationRole,
  notificationDtoSchema,
  toBroadcastNotificationDto,
  toDirectNotificationDto,
  userRoom,
  type NotificationCategory,
  type NotificationEventType,
} from "@eee/schemas";

import { getRealtimeBus } from "@/lib/realtime/hub";

import { createBroadcastNotification, createDirectNotification } from "./notifications.repo";
import { getActiveNotificationUser, resolveNotificationUsersFromPersonIds } from "./rooms";

function trimText(value: string, max: number): string {
  const clean = value.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}

export type DirectNotificationPayload = {
  recipientUid: string;
  /** Optional skip when the actor is the recipient (defaults to skipping self). */
  excludeUid?: string | null;
  type: NotificationEventType;
  category: NotificationCategory;
  title: string;
  body: string;
  href: string;
  actorName?: string | null;
  dedupeKey: string;
};

/**
 * Decoupled direct emitter: verifies target is an active Student/Alumni/Teacher,
 * persists idempotently first (for offline durability), then best-effort pushes
 * over Socket.IO without ever failing the parent business mutation.
 */
export async function emitDirectNotification(input: DirectNotificationPayload): Promise<boolean> {
  try {
    const recipient = await getActiveNotificationUser(input.recipientUid, {
      excludeUid: input.excludeUid,
    });
    if (!recipient) return false;

    const { created, doc } = await createDirectNotification({
      recipientUid: recipient.uid,
      recipientCreatedAt: recipient.createdAt,
      type: input.type,
      category: input.category,
      title: trimText(input.title, 120),
      body: trimText(input.body, 240),
      href: input.href,
      actorName: input.actorName ? trimText(input.actorName, 120) : null,
      dedupeKey: input.dedupeKey,
    });

    if (!created) return false;

    const dto = notificationDtoSchema.parse(toDirectNotificationDto(doc));
    try {
      getRealtimeBus().emitToRooms([userRoom(recipient.uid)], "notification:new", {
        item: dto,
        serverTime: doc.createdAt,
      });
    } catch (pushErr) {
      console.error("[notifications] socket push failed (direct)", pushErr);
    }
    return true;
  } catch (err) {
    console.error("[notifications] emitDirectNotification failed", err);
    return false;
  }
}

export type DirectToPeoplePayload = Omit<DirectNotificationPayload, "recipientUid"> & {
  personIds: readonly string[];
};

/**
 * Emits a direct notification to every active Student/Alumni/Teacher linked to `personIds`.
 * Caps fan-out to small teams (≤ 25); never queries inside a loop.
 */
export async function emitDirectToPeople(input: DirectToPeoplePayload): Promise<number> {
  try {
    const recipients = await resolveNotificationUsersFromPersonIds(input.personIds.slice(0, 25), {
      excludeUid: input.excludeUid,
    });
    if (recipients.length === 0) return 0;

    let sent = 0;
    await Promise.all(
      recipients.map(async (recipient) => {
        const { created, doc } = await createDirectNotification({
          recipientUid: recipient.uid,
          recipientCreatedAt: recipient.createdAt,
          type: input.type,
          category: input.category,
          title: trimText(input.title, 120),
          body: trimText(input.body, 240),
          href: input.href,
          actorName: input.actorName ? trimText(input.actorName, 120) : null,
          dedupeKey: input.dedupeKey,
        });
        if (!created) return;
        sent++;
        const dto = notificationDtoSchema.parse(toDirectNotificationDto(doc));
        try {
          getRealtimeBus().emitToRooms([userRoom(recipient.uid)], "notification:new", {
            item: dto,
            serverTime: doc.createdAt,
          });
        } catch (pushErr) {
          console.error("[notifications] socket push failed (people)", pushErr);
        }
      }),
    );
    return sent;
  } catch (err) {
    console.error("[notifications] emitDirectToPeople failed", err);
    return 0;
  }
}

export type BroadcastNotificationPayload = {
  targetRooms: string[];
  excludeUid?: string | null;
  type: NotificationEventType;
  category: NotificationCategory;
  title: string;
  body: string;
  href: string;
  actorName?: string | null;
  dedupeKey: string;
};

/**
 * Decoupled broadcast emitter: writes 1 single document to `broadcastNotifications`
 * regardless of audience size, then pushes 1 Socket.IO event to all `targetRooms`.
 * Strictly filters target rooms so Admin/Staff rooms are never targeted.
 */
export async function emitBroadcastNotification(
  input: BroadcastNotificationPayload,
): Promise<boolean> {
  try {
    const rooms = [...new Set(input.targetRooms)].filter(
      (r) =>
        r === "role:student" ||
        r === "role:alumni" ||
        r === "role:teacher" ||
        r.startsWith("batch:") ||
        r.startsWith("event:"),
    );
    if (rooms.length === 0) return false;

    const excludeUser = input.excludeUid ? await getActiveNotificationUser(input.excludeUid) : null;

    const { created, doc } = await createBroadcastNotification({
      targetRooms: rooms,
      excludeUid: input.excludeUid ?? null,
      excludeUserCreatedAt:
        excludeUser && isNotificationRole(excludeUser.role) ? excludeUser.createdAt : null,
      type: input.type,
      category: input.category,
      title: trimText(input.title, 120),
      body: trimText(input.body, 240),
      href: input.href,
      actorName: input.actorName ? trimText(input.actorName, 120) : null,
      dedupeKey: input.dedupeKey,
    });

    if (!created) return false;

    const dto = notificationDtoSchema.parse(toBroadcastNotificationDto(doc, null));
    try {
      getRealtimeBus().emitToRooms(
        doc.targetRooms,
        "notification:new",
        { item: dto, serverTime: doc.createdAt },
        { excludeUid: doc.excludeUid },
      );
    } catch (pushErr) {
      console.error("[notifications] socket push failed (broadcast)", pushErr);
    }
    return true;
  } catch (err) {
    console.error("[notifications] emitBroadcastNotification failed", err);
    return false;
  }
}
