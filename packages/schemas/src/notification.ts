import { z } from "zod";

import { DEFAULT_TENANT_ID, docId, isoDate } from "./common";

/** Only approved Student, Alumni, and Teacher roles receive notifications. */
export const NOTIFICATION_ROLES = ["student", "alumni", "teacher"] as const;
export type NotificationRole = (typeof NOTIFICATION_ROLES)[number];

export function isNotificationRole(role: unknown): role is NotificationRole {
  return typeof role === "string" && (NOTIFICATION_ROLES as readonly string[]).includes(role);
}

export const NOTIFICATION_RETENTION_DAYS = 90;
export const MAX_READ_BROADCAST_IDS = 100;
export const MAX_SYNC_ITEMS = 50;
export const DEFAULT_NOTIFICATION_PAGE_SIZE = 20;
export const MAX_USER_EVENT_ROOMS = 20;

export const notificationCategory = z.enum([
  "project",
  "graduation",
  "news",
  "event",
  "opportunity",
  "paper",
  "achievement",
  "account",
  "system",
]);
export type NotificationCategory = z.infer<typeof notificationCategory>;

export const NOTIFICATION_CATEGORY_LABEL: Record<NotificationCategory, string> = {
  project: "Projects",
  graduation: "Graduation",
  news: "News & Notices",
  event: "Events",
  opportunity: "Opportunities",
  paper: "Papers",
  achievement: "Achievements",
  account: "Account",
  system: "Department",
};

export const notificationScope = z.enum(["direct", "broadcast"]);
export type NotificationScope = z.infer<typeof notificationScope>;

export const notificationEventType = z.enum([
  "project.submitted",
  "project.withdrawn",
  "project.reviewed",
  "project.featured",
  "project.status_changed",
  "graduation.upgrade_approved",
  "graduation.extend_approved",
  "graduation.request_rejected",
  "graduation.auto_transitioned",
  "news.published",
  "event.published",
  "event.organizer_assigned",
  "event.updated",
  "event.cancelled",
  "event.registration_received",
  "opportunity.published",
  "opportunity.moderated",
  "opportunity.application_received",
  "paper.published",
  "paper.tagged",
  "achievement.awarded",
  "research.head_assigned",
  "account.approved",
  "account.role_changed",
  "supervisor.allocated",
  "supervisor.request_rejected",
  "supervisor.cleared",
]);
export type NotificationEventType = z.infer<typeof notificationEventType>;

const safeHref = z
  .string()
  .min(1)
  .max(200)
  .refine(
    (v) =>
      v.startsWith("/") &&
      !v.startsWith("//") &&
      !v.includes("\\") &&
      ![...v].some((ch) => ch.charCodeAt(0) < 0x20 || ch.charCodeAt(0) === 0x7f),
    {
      message: "Notification link must be a relative internal path",
    },
  );

const roomName = z
  .string()
  .min(3)
  .max(80)
  .regex(/^(user|role|batch|event):[a-zA-Z0-9_-]+$/);

/** `userNotifications/{id}` — personal/direct notifications (1 doc per recipient). */
export const userNotificationSchema = z.object({
  id: docId,
  tenantId: z.string().default(DEFAULT_TENANT_ID),
  recipientUid: z.string().min(1).max(128),
  type: notificationEventType,
  category: notificationCategory,
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().min(1).max(240),
  href: safeHref,
  actorName: z.string().trim().max(120).nullable().default(null),
  dedupeKey: z.string().min(1).max(180),
  read: z.boolean().default(false),
  readAt: isoDate.nullable().default(null),
  createdAt: isoDate,
  expiresAt: isoDate,
});
export type UserNotification = z.infer<typeof userNotificationSchema>;

/** `broadcastNotifications/{id}` — shared role/scoped-group notifications (1 doc total). */
export const broadcastNotificationSchema = z.object({
  id: docId,
  tenantId: z.string().default(DEFAULT_TENANT_ID),
  targetRooms: z.array(roomName).min(1).max(10),
  excludeUid: z.string().min(1).max(128).nullable().default(null),
  type: notificationEventType,
  category: notificationCategory,
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().min(1).max(240),
  href: safeHref,
  actorName: z.string().trim().max(120).nullable().default(null),
  dedupeKey: z.string().min(1).max(180),
  createdAt: isoDate,
  expiresAt: isoDate,
});
export type BroadcastNotification = z.infer<typeof broadcastNotificationSchema>;

/** Compact read-broadcast metadata stored on `notificationState/{uid}` to avoid `getMany` reads. */
export const readBroadcastEntrySchema = z.object({
  id: docId,
  createdAt: isoDate,
  /** Optional for backwards compatibility with older entries; used to ignore purged broadcasts. */
  expiresAt: isoDate.optional(),
  rooms: z.array(roomName).min(1).max(10),
});
export type ReadBroadcastEntry = z.infer<typeof readBroadcastEntrySchema>;

/** `notificationState/{uid}` — per-user unread counter and broadcast read watermark. */
export const notificationStateSchema = z.object({
  id: z.string().min(1).max(128),
  tenantId: z.string().default(DEFAULT_TENANT_ID),
  directUnreadCount: z.number().int().min(0).default(0),
  broadcastReadBefore: isoDate,
  readBroadcastIds: z.array(docId).max(MAX_READ_BROADCAST_IDS).default([]),
  /** Snapshot of read broadcasts (id + createdAt + rooms) so unread count requires 0 extra doc reads. */
  readBroadcastEntries: z.array(readBroadcastEntrySchema).max(MAX_READ_BROADCAST_IDS).default([]),
  /** Up to 20 active event IDs the user is registered/waitlisted for (avoids N+1 room reads). */
  registeredEventIds: z.array(docId).max(MAX_USER_EVENT_ROOMS).default([]),
  updatedAt: isoDate,
});
export type NotificationState = z.infer<typeof notificationStateSchema>;

/** Safe wire DTO pushed over Socket.IO, SSR, and `/api/portal/notifications`. Zero UIDs or internal keys. */
export const notificationDtoSchema = z.object({
  id: docId,
  scope: notificationScope,
  type: notificationEventType,
  category: notificationCategory,
  title: z.string().min(1).max(120),
  body: z.string().min(1).max(240),
  href: safeHref,
  actorName: z.string().max(120).nullable(),
  read: z.boolean(),
  createdAt: isoDate,
});
export type NotificationDTO = z.infer<typeof notificationDtoSchema>;

/** Client -> Server strict inputs. */
export const notificationSyncInput = z
  .object({
    since: isoDate,
  })
  .strict();
export type NotificationSyncInput = z.infer<typeof notificationSyncInput>;

export const notificationMarkReadInput = z
  .object({
    id: docId,
    scope: notificationScope,
  })
  .strict();
export type NotificationMarkReadInput = z.infer<typeof notificationMarkReadInput>;

export const notificationListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(DEFAULT_NOTIFICATION_PAGE_SIZE),
  cursor: z.string().max(400).optional(),
  category: notificationCategory.optional(),
});
export type NotificationListQuery = z.infer<typeof notificationListQuerySchema>;

export type NotificationInitialData = {
  items: NotificationDTO[];
  unreadCount: number;
  nextCursor: string | null;
  syncedAt: string;
};

export type NotificationSyncResponse =
  | {
      ok: true;
      items: NotificationDTO[];
      unreadCount: number;
      truncated: boolean;
      nextCursor: string | null;
      serverTime: string;
    }
  | { ok: false; code: string };

export type ServerToClientEvents = {
  "notification:new": (payload: { item: NotificationDTO; serverTime: string }) => void;
  "notification:read": (payload: { id: string; scope: NotificationScope }) => void;
  "notification:read_all": (payload: { before: string }) => void;
  "session:role_changed": (payload: { nextRole: string }) => void;
  "session:revoked": (payload: { reason: "logout" | "suspended" | "revoked" | "expired" }) => void;
};

export type ClientToServerEvents = {
  "notification:sync": (
    input: NotificationSyncInput,
    ack: (res: NotificationSyncResponse) => void,
  ) => void;
  "notification:mark_read": (
    input: NotificationMarkReadInput,
    ack: (res: { ok: boolean }) => void,
  ) => void;
  "notification:mark_all_read": (ack: (res: { ok: boolean; before?: string }) => void) => void;
};

/** Room builders (always called server-side). */
export function userRoom(uid: string): string {
  return `user:${uid}`;
}

export function roleRoom(role: NotificationRole): string {
  return `role:${role}`;
}

export function batchRoom(batch: string | null | undefined): string | null {
  if (!batch) return null;
  const norm = batch
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!norm || norm.length > 40) return null;
  return `batch:${norm}`;
}

export function eventRoom(eventId: string): string {
  return `event:${eventId}`;
}

/**
 * Maps news/event audience to the exact Socket.IO role rooms among Student, Alumni, Teacher.
 * Strictly mirrors RBAC (`news:view-students`, `news:view-alumni`, `audienceAllows`).
 */
export function audienceToRoleRooms(
  audience: "public" | "members" | "students" | "alumni",
): string[] {
  switch (audience) {
    case "students":
      return [roleRoom("student"), roleRoom("teacher")];
    case "alumni":
      return [roleRoom("alumni"), roleRoom("teacher")];
    case "public":
    case "members":
      return [roleRoom("student"), roleRoom("alumni"), roleRoom("teacher")];
  }
}

export function notificationExpiresAt(nowIso: string, days = NOTIFICATION_RETENTION_DAYS): string {
  const ms = Date.parse(nowIso);
  const base = Number.isNaN(ms) ? Date.now() : ms;
  return new Date(base + days * 86_400_000).toISOString();
}

export function isBroadcastRead(
  doc: Pick<BroadcastNotification, "id" | "createdAt">,
  state: Pick<NotificationState, "broadcastReadBefore" | "readBroadcastIds"> | null,
): boolean {
  if (!state) return false;
  if (doc.createdAt <= state.broadcastReadBefore) return true;
  return state.readBroadcastIds.includes(doc.id);
}

export function toDirectNotificationDto(doc: UserNotification): NotificationDTO {
  return {
    id: doc.id,
    scope: "direct",
    type: doc.type,
    category: doc.category,
    title: doc.title,
    body: doc.body,
    href: doc.href,
    actorName: doc.actorName,
    read: doc.read,
    createdAt: doc.createdAt,
  };
}

export function toBroadcastNotificationDto(
  doc: BroadcastNotification,
  state: Pick<NotificationState, "broadcastReadBefore" | "readBroadcastIds"> | null,
): NotificationDTO {
  return {
    id: doc.id,
    scope: "broadcast",
    type: doc.type,
    category: doc.category,
    title: doc.title,
    body: doc.body,
    href: doc.href,
    actorName: doc.actorName,
    read: isBroadcastRead(doc, state),
    createdAt: doc.createdAt,
  };
}
