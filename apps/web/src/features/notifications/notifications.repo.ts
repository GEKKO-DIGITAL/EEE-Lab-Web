import "server-only";

import { createHash } from "node:crypto";

import {
  broadcastNotificationSchema,
  COLLECTIONS,
  DEFAULT_NOTIFICATION_PAGE_SIZE,
  DEFAULT_TENANT_ID,
  isBroadcastRead,
  MAX_READ_BROADCAST_IDS,
  MAX_SYNC_ITEMS,
  MAX_USER_EVENT_ROOMS,
  NOTIFICATION_RETENTION_DAYS,
  notificationExpiresAt,
  toBroadcastNotificationDto,
  toDirectNotificationDto,
  userNotificationSchema,
  type BroadcastNotification,
  type NotificationCategory,
  type NotificationDTO,
  type NotificationEventType,
  type NotificationInitialData,
  type NotificationScope,
  type NotificationState,
  type ReadBroadcastEntry,
  type User,
  type UserNotification,
} from "@eee/schemas";

import { decodeCursor, encodeCursor, getDb, inc, type OrderBy, type Where } from "@/lib/db";
import { AppError } from "@/lib/errors/app-error";

const ORDER_DESC: OrderBy[] = [["createdAt", "desc"]];
const MAX_BROADCAST_REFILL_PASSES = 3;

export function deterministicNotificationId(dedupeKey: string): string {
  const hash = createHash("sha256").update(dedupeKey).digest("base64url").slice(0, 22);
  return `n_${hash}`;
}

function compareDesc(
  a: Pick<NotificationDTO, "createdAt" | "id">,
  b: Pick<NotificationDTO, "createdAt" | "id">,
) {
  if (a.createdAt !== b.createdAt) return a.createdAt > b.createdAt ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

function retentionCutoffIso(nowIso: string): string {
  const ms = Date.parse(nowIso);
  const base = Number.isNaN(ms) ? Date.now() : ms;
  return new Date(base - NOTIFICATION_RETENTION_DAYS * 86_400_000).toISOString();
}

function isReadBroadcastEntryLive(entry: ReadBroadcastEntry, nowIso: string, cutoffIso: string) {
  return entry.expiresAt ? entry.expiresAt > nowIso : entry.createdAt > cutoffIso;
}

function defaultNotificationState(user: Pick<User, "uid" | "createdAt">): NotificationState {
  return {
    id: user.uid,
    tenantId: DEFAULT_TENANT_ID,
    directUnreadCount: 0,
    broadcastReadBefore: user.createdAt,
    readBroadcastIds: [],
    readBroadcastEntries: [],
    registeredEventIds: [],
    updatedAt: user.createdAt,
  };
}

export async function getNotificationState(
  user: Pick<User, "uid" | "createdAt">,
): Promise<NotificationState> {
  const db = await getDb();
  const existing = await db
    .collection<NotificationState>(COLLECTIONS.notificationState)
    .get(user.uid);
  if (existing) {
    return {
      ...defaultNotificationState(user),
      ...existing,
      readBroadcastIds: existing.readBroadcastIds ?? [],
      readBroadcastEntries: existing.readBroadcastEntries ?? [],
      registeredEventIds: existing.registeredEventIds ?? [],
    };
  }
  return defaultNotificationState(user);
}

/** Tracks an active event registration on `notificationState/{uid}` (avoids scanning events on every request). */
export async function trackEventRoomRegistration(
  user: Pick<User, "uid" | "createdAt">,
  eventId: string,
): Promise<void> {
  const db = await getDb();
  const now = db.now();
  const stateCol = db.collection<NotificationState>(COLLECTIONS.notificationState);

  await db.transaction(async (tx) => {
    const existing = await tx.get(stateCol, user.uid);
    const prev = existing?.registeredEventIds ?? [];
    const next = [...prev.filter((id) => id !== eventId), eventId].slice(-MAX_USER_EVENT_ROOMS);
    if (existing) {
      tx.update(stateCol, user.uid, { registeredEventIds: next, updatedAt: now });
    } else {
      tx.set(stateCol, user.uid, {
        ...defaultNotificationState(user),
        registeredEventIds: next,
        updatedAt: now,
      });
    }
  });
}

/** Removes a cancelled event registration from `notificationState/{uid}`. */
export async function untrackEventRoomRegistration(
  user: Pick<User, "uid" | "createdAt">,
  eventId: string,
): Promise<void> {
  const db = await getDb();
  const now = db.now();
  const stateCol = db.collection<NotificationState>(COLLECTIONS.notificationState);

  await db.transaction(async (tx) => {
    const existing = await tx.get(stateCol, user.uid);
    if (!existing) return;
    const prev = existing.registeredEventIds ?? [];
    if (!prev.includes(eventId)) return;
    tx.update(stateCol, user.uid, {
      registeredEventIds: prev.filter((id) => id !== eventId),
      updatedAt: now,
    });
  });
}

export type CreateDirectInput = {
  recipientUid: string;
  recipientCreatedAt: string;
  type: NotificationEventType;
  category: NotificationCategory;
  title: string;
  body: string;
  href: string;
  actorName: string | null;
  dedupeKey: string;
  now?: string;
};

/**
 * Persists a personal notification and atomically increments `notificationState.directUnreadCount`.
 * Strictly idempotent by `(recipientUid, dedupeKey)` — retries never create duplicates or double-count.
 */
export async function createDirectNotification(
  input: CreateDirectInput,
): Promise<{ created: boolean; doc: UserNotification }> {
  const db = await getDb();
  const now = input.now ?? db.now();
  const id = deterministicNotificationId(`direct:${input.recipientUid}:${input.dedupeKey}`);

  const doc = userNotificationSchema.parse({
    id,
    tenantId: DEFAULT_TENANT_ID,
    recipientUid: input.recipientUid,
    type: input.type,
    category: input.category,
    title: input.title,
    body: input.body,
    href: input.href,
    actorName: input.actorName,
    dedupeKey: input.dedupeKey,
    read: false,
    readAt: null,
    createdAt: now,
    expiresAt: notificationExpiresAt(now),
  });

  const directCol = db.collection<UserNotification>(COLLECTIONS.userNotifications);
  const stateCol = db.collection<NotificationState>(COLLECTIONS.notificationState);

  return db.transaction(async (tx) => {
    const existing = await tx.get(directCol, id);
    if (existing) return { created: false, doc: existing };

    const state = await tx.get(stateCol, input.recipientUid);
    tx.set(directCol, id, doc);
    if (state) {
      tx.update(stateCol, input.recipientUid, {
        directUnreadCount: inc(1),
        updatedAt: now,
      });
    } else {
      tx.set(stateCol, input.recipientUid, {
        id: input.recipientUid,
        tenantId: DEFAULT_TENANT_ID,
        directUnreadCount: 1,
        broadcastReadBefore: input.recipientCreatedAt,
        readBroadcastIds: [],
        readBroadcastEntries: [],
        registeredEventIds: [],
        updatedAt: now,
      });
    }
    return { created: true, doc };
  });
}

export type CreateBroadcastInput = {
  targetRooms: string[];
  excludeUid?: string | null;
  excludeUserCreatedAt?: string | null;
  type: NotificationEventType;
  category: NotificationCategory;
  title: string;
  body: string;
  href: string;
  actorName: string | null;
  dedupeKey: string;
  now?: string;
};

/**
 * Persists a single shared broadcast document (O(1) writes regardless of audience size).
 * If `excludeUid` is a notification-eligible member (e.g. a teacher publishing an event),
 * records the broadcast ID in their `readBroadcastIds` so aggregate unread counts remain exact.
 */
export async function createBroadcastNotification(
  input: CreateBroadcastInput,
): Promise<{ created: boolean; doc: BroadcastNotification }> {
  const db = await getDb();
  const now = input.now ?? db.now();
  const id = deterministicNotificationId(`broadcast:${input.dedupeKey}`);

  const doc = broadcastNotificationSchema.parse({
    id,
    tenantId: DEFAULT_TENANT_ID,
    targetRooms: [...new Set(input.targetRooms)],
    excludeUid: input.excludeUid ?? null,
    type: input.type,
    category: input.category,
    title: input.title,
    body: input.body,
    href: input.href,
    actorName: input.actorName,
    dedupeKey: input.dedupeKey,
    createdAt: now,
    expiresAt: notificationExpiresAt(now),
  });

  const broadcastCol = db.collection<BroadcastNotification>(COLLECTIONS.broadcastNotifications);
  const stateCol = db.collection<NotificationState>(COLLECTIONS.notificationState);

  return db.transaction(async (tx) => {
    const existing = await tx.get(broadcastCol, id);
    if (existing) return { created: false, doc: existing };

    const excludeState =
      input.excludeUid && input.excludeUserCreatedAt
        ? await tx.get(stateCol, input.excludeUid)
        : null;

    tx.set(broadcastCol, id, doc);

    if (input.excludeUid && input.excludeUserCreatedAt) {
      const cutoff = retentionCutoffIso(now);
      const nextReadEntries = [
        ...(excludeState?.readBroadcastEntries ?? []).filter(
          (x) => x.id !== id && isReadBroadcastEntryLive(x, now, cutoff),
        ),
        { id, createdAt: doc.createdAt, expiresAt: doc.expiresAt, rooms: doc.targetRooms },
      ].slice(-MAX_READ_BROADCAST_IDS);
      const liveEntryIds = new Set(nextReadEntries.map((x) => x.id));
      const nextReadIds = [
        ...(excludeState?.readBroadcastIds ?? []).filter(
          (x) =>
            x !== id &&
            (liveEntryIds.has(x) ||
              !(excludeState?.readBroadcastEntries ?? []).some((e) => e.id === x)),
        ),
        id,
      ].slice(-MAX_READ_BROADCAST_IDS);
      if (excludeState) {
        tx.update(stateCol, input.excludeUid, {
          readBroadcastIds: nextReadIds,
          readBroadcastEntries: nextReadEntries,
          updatedAt: now,
        });
      } else {
        tx.set(stateCol, input.excludeUid, {
          id: input.excludeUid,
          tenantId: DEFAULT_TENANT_ID,
          directUnreadCount: 0,
          broadcastReadBefore: input.excludeUserCreatedAt,
          readBroadcastIds: nextReadIds,
          readBroadcastEntries: nextReadEntries,
          registeredEventIds: [],
          updatedAt: now,
        });
      }
    }

    return { created: true, doc };
  });
}

/**
 * Computes exact unread count using 1 state point-read + 1 aggregate `.count()` query.
 * Reads compact `readBroadcastEntries` directly from `notificationState/{uid}` (0 extra doc reads);
 * falls back to `getMany` only for legacy `readBroadcastIds` without an inline snapshot.
 */
export async function computeUnreadCount(
  user: Pick<User, "uid" | "createdAt">,
  rooms: readonly string[],
  providedState?: NotificationState,
): Promise<number> {
  const state = providedState ?? (await getNotificationState(user));
  const directUnread = Math.max(0, state.directUnreadCount);
  if (rooms.length === 0) return directUnread;

  const db = await getDb();
  const broadcastCol = db.collection<BroadcastNotification>(COLLECTIONS.broadcastNotifications);

  const entryById = new Map((state.readBroadcastEntries ?? []).map((e) => [e.id, e]));
  const legacyMissingIds = state.readBroadcastIds.filter((id) => !entryById.has(id));

  const [rawBroadcastCount, legacyDocs] = await Promise.all([
    broadcastCol.count({
      where: [
        ["targetRooms", "array-contains-any", [...rooms]],
        ["createdAt", ">", state.broadcastReadBefore],
      ],
    }),
    legacyMissingIds.length > 0
      ? broadcastCol.getMany(legacyMissingIds)
      : Promise.resolve([] as BroadcastNotification[]),
  ]);

  const roomSet = new Set(rooms);
  const now = db.now();
  const cutoff = retentionCutoffIso(now);
  let validReadBroadcasts = 0;

  for (const id of state.readBroadcastIds) {
    const entry = entryById.get(id);
    if (
      entry &&
      entry.createdAt > state.broadcastReadBefore &&
      isReadBroadcastEntryLive(entry, now, cutoff) &&
      entry.rooms.some((r) => roomSet.has(r))
    ) {
      validReadBroadcasts++;
    }
  }
  for (const b of legacyDocs) {
    if (
      b.createdAt > state.broadcastReadBefore &&
      b.expiresAt > now &&
      b.targetRooms.some((r) => roomSet.has(r))
    ) {
      validReadBroadcasts++;
    }
  }

  return directUnread + Math.max(0, rawBroadcastCount - validReadBroadcasts);
}

/**
 * Merges `userNotifications` + `broadcastNotifications` with compound cursor `(createdAt DESC, id ASC)`.
 * Refills broadcast pages (bounded to 3 passes) when `excludeUid === user.uid` removes rows,
 * so older notices are never truncated when a user authored many broadcasts in a row.
 */
export async function listNotificationsPage(
  user: Pick<User, "uid" | "createdAt">,
  rooms: readonly string[],
  opts: {
    limit?: number;
    cursor?: string | null;
    category?: NotificationCategory;
    state?: NotificationState;
  } = {},
): Promise<{ items: NotificationDTO[]; nextCursor: string | null }> {
  const limit = Math.min(Math.max(opts.limit ?? DEFAULT_NOTIFICATION_PAGE_SIZE, 1), 50);
  const db = await getDb();
  const state = opts.state ?? (await getNotificationState(user));
  const startAfter = decodeCursor(opts.cursor, 2);

  const directWhere: Where[] = [["recipientUid", "==", user.uid]];
  if (opts.category) directWhere.push(["category", "==", opts.category]);

  const broadcastWhere: Where[] =
    rooms.length > 0 ? [["targetRooms", "array-contains-any", [...rooms]]] : [];
  if (opts.category && broadcastWhere.length > 0) {
    broadcastWhere.push(["category", "==", opts.category]);
  }

  const directPromise = db.collection<UserNotification>(COLLECTIONS.userNotifications).query({
    where: directWhere,
    orderBy: ORDER_DESC,
    limit: limit + 1,
    startAfter,
  });

  const visibleBroadcasts: BroadcastNotification[] = [];
  let broadcastExhausted = rooms.length === 0;
  let broadcastCursor: unknown[] | undefined = startAfter;
  let lastRawBroadcast: BroadcastNotification | null = null;

  if (rooms.length > 0) {
    const broadcastCol = db.collection<BroadcastNotification>(COLLECTIONS.broadcastNotifications);
    for (let pass = 0; pass < MAX_BROADCAST_REFILL_PASSES; pass++) {
      const batch = await broadcastCol.query({
        where: broadcastWhere,
        orderBy: ORDER_DESC,
        limit: limit + 1,
        startAfter: broadcastCursor,
      });
      if (batch.length === 0) {
        broadcastExhausted = true;
        break;
      }
      for (const b of batch) {
        if (b.excludeUid !== user.uid) visibleBroadcasts.push(b);
      }
      lastRawBroadcast = batch[batch.length - 1] ?? null;
      if (batch.length <= limit) {
        broadcastExhausted = true;
        break;
      }
      if (visibleBroadcasts.length > limit) {
        break;
      }
      broadcastCursor = lastRawBroadcast
        ? [lastRawBroadcast.createdAt, lastRawBroadcast.id]
        : undefined;
    }
  }

  const directRows = await directPromise;

  const merged: NotificationDTO[] = [
    ...directRows.map(toDirectNotificationDto),
    ...visibleBroadcasts.map((b) => toBroadcastNotificationDto(b, state)),
  ].sort(compareDesc);

  const hasMore = merged.length > limit || (!broadcastExhausted && lastRawBroadcast !== null);
  const items = merged.length > limit ? merged.slice(0, limit) : merged;
  const cursorAnchor = items[items.length - 1] ?? lastRawBroadcast;

  return {
    items,
    nextCursor:
      hasMore && cursorAnchor ? encodeCursor([cursorAnchor.createdAt, cursorAnchor.id]) : null,
  };
}

/** Single boot hydration used in PortalLayout SSR (zero extra client HTTP fetch). */
export async function getInitialNotifications(
  user: Pick<User, "uid" | "createdAt">,
  rooms: readonly string[],
  providedState?: NotificationState,
): Promise<NotificationInitialData> {
  const db = await getDb();
  const syncedAt = db.now();
  const state = providedState ?? (await getNotificationState(user));
  const [page, unreadCount] = await Promise.all([
    listNotificationsPage(user, rooms, {
      limit: DEFAULT_NOTIFICATION_PAGE_SIZE,
      state,
    }),
    computeUnreadCount(user, rooms, state),
  ]);
  return {
    items: page.items,
    unreadCount,
    nextCursor: page.nextCursor,
    syncedAt,
  };
}

/**
 * Reconnect delta catch-up (`since` watermark).
 * Caps response at `MAX_SYNC_ITEMS` (50); if exceeded, returns top 20 with `truncated: true`.
 */
export async function syncNotificationsSince(
  user: Pick<User, "uid" | "createdAt">,
  rooms: readonly string[],
  sinceIso: string,
): Promise<{
  items: NotificationDTO[];
  unreadCount: number;
  truncated: boolean;
  nextCursor: string | null;
  serverTime: string;
}> {
  const db = await getDb();
  const serverTime = db.now();
  const state = await getNotificationState(user);

  const [directRows, broadcastRows, unreadCount] = await Promise.all([
    db.collection<UserNotification>(COLLECTIONS.userNotifications).query({
      where: [
        ["recipientUid", "==", user.uid],
        ["createdAt", ">", sinceIso],
      ],
      orderBy: ORDER_DESC,
      limit: MAX_SYNC_ITEMS + 1,
    }),
    rooms.length > 0
      ? db.collection<BroadcastNotification>(COLLECTIONS.broadcastNotifications).query({
          where: [
            ["targetRooms", "array-contains-any", [...rooms]],
            ["createdAt", ">", sinceIso],
          ],
          orderBy: ORDER_DESC,
          limit: MAX_SYNC_ITEMS + 1,
        })
      : Promise.resolve([] as BroadcastNotification[]),
    computeUnreadCount(user, rooms, state),
  ]);

  const merged: NotificationDTO[] = [
    ...directRows.map(toDirectNotificationDto),
    ...broadcastRows
      .filter((b) => b.excludeUid !== user.uid)
      .map((b) => toBroadcastNotificationDto(b, state)),
  ].sort(compareDesc);

  const truncated = merged.length > MAX_SYNC_ITEMS;
  const items = truncated ? merged.slice(0, DEFAULT_NOTIFICATION_PAGE_SIZE) : merged;
  const last = items[items.length - 1];
  const nextCursor = truncated && last ? encodeCursor([last.createdAt, last.id]) : null;

  return { items, unreadCount, truncated, nextCursor, serverTime };
}

/** Marks a single notification read with strict ownership/audience verification (IDOR-safe). */
export async function markNotificationRead(
  user: Pick<User, "uid" | "createdAt">,
  rooms: readonly string[],
  input: { id: string; scope: NotificationScope },
): Promise<{ changed: boolean }> {
  const db = await getDb();
  const now = db.now();
  const stateCol = db.collection<NotificationState>(COLLECTIONS.notificationState);

  if (input.scope === "direct") {
    const directCol = db.collection<UserNotification>(COLLECTIONS.userNotifications);
    return db.transaction(async (tx) => {
      const doc = await tx.get(directCol, input.id);
      if (!doc || doc.recipientUid !== user.uid) {
        throw new AppError("not-found", "Notification");
      }
      if (doc.read) return { changed: false };

      const state = await tx.get(stateCol, user.uid);
      tx.update(directCol, doc.id, { read: true, readAt: now });
      if (state) {
        tx.update(stateCol, user.uid, {
          directUnreadCount: Math.max(0, state.directUnreadCount - 1),
          updatedAt: now,
        });
      }
      return { changed: true };
    });
  }

  const broadcastCol = db.collection<BroadcastNotification>(COLLECTIONS.broadcastNotifications);
  const roomSet = new Set(rooms);
  return db.transaction(async (tx) => {
    const doc = await tx.get(broadcastCol, input.id);
    if (!doc || !doc.targetRooms.some((r) => roomSet.has(r))) {
      throw new AppError("not-found", "Notification");
    }
    const existingState = await tx.get(stateCol, user.uid);
    const effectiveState = existingState
      ? {
          ...defaultNotificationState(user),
          ...existingState,
          readBroadcastIds: existingState.readBroadcastIds ?? [],
          readBroadcastEntries: existingState.readBroadcastEntries ?? [],
          registeredEventIds: existingState.registeredEventIds ?? [],
        }
      : defaultNotificationState(user);
    if (isBroadcastRead(doc, effectiveState)) return { changed: false };

    const cutoff = retentionCutoffIso(now);
    const nextEntries = [
      ...effectiveState.readBroadcastEntries.filter(
        (e) => e.id !== doc.id && isReadBroadcastEntryLive(e, now, cutoff),
      ),
      { id: doc.id, createdAt: doc.createdAt, expiresAt: doc.expiresAt, rooms: doc.targetRooms },
    ].slice(-MAX_READ_BROADCAST_IDS);
    const liveEntryIds = new Set(nextEntries.map((e) => e.id));
    const nextIds = [
      ...effectiveState.readBroadcastIds.filter(
        (id) =>
          id !== doc.id &&
          (liveEntryIds.has(id) || !effectiveState.readBroadcastEntries.some((e) => e.id === id)),
      ),
      doc.id,
    ].slice(-MAX_READ_BROADCAST_IDS);
    if (existingState) {
      tx.update(stateCol, user.uid, {
        readBroadcastIds: nextIds,
        readBroadcastEntries: nextEntries,
        updatedAt: now,
      });
    } else {
      tx.set(stateCol, user.uid, {
        ...effectiveState,
        readBroadcastIds: nextIds,
        readBroadcastEntries: nextEntries,
        updatedAt: now,
      });
    }
    return { changed: true };
  });
}

/**
 * Marks all notifications created at or before `before` as read:
 * 1. Commits batched direct updates strictly bounded by `createdAt <= before` so concurrent
 *    notifications arriving mid-flight are never wiped out.
 * 2. Updates `notificationState/{uid}` AFTER batches succeed: preserves concurrent direct
 *    arrivals, preserves post-watermark `readBroadcastIds`/`readBroadcastEntries`, and keeps
 *    `registeredEventIds`.
 */
export async function markAllNotificationsRead(
  user: Pick<User, "uid" | "createdAt">,
  beforeOverride?: string,
): Promise<{ before: string }> {
  const db = await getDb();
  const before = beforeOverride ?? db.now();
  const stateCol = db.collection<NotificationState>(COLLECTIONS.notificationState);
  const directCol = db.collection<UserNotification>(COLLECTIONS.userNotifications);

  let markedDirect = 0;
  for (let page = 0; page < 5; page++) {
    const unread = await directCol.query({
      where: [
        ["recipientUid", "==", user.uid],
        ["read", "==", false],
        ["createdAt", "<=", before],
      ],
      orderBy: ORDER_DESC,
      limit: 400,
    });
    if (unread.length === 0) break;
    const batch = db.batch();
    for (const doc of unread) {
      batch.update(directCol, doc.id, { read: true, readAt: before });
    }
    await batch.commit();
    markedDirect += unread.length;
    if (unread.length < 400) break;
  }

  const beforeCountAt = db.now();
  const remainingUnread = await directCol.count({
    where: [
      ["recipientUid", "==", user.uid],
      ["read", "==", false],
    ],
  });

  await db.transaction(async (tx) => {
    const existing = await tx.get(stateCol, user.uid);
    const nextWatermark =
      existing && existing.broadcastReadBefore > before ? existing.broadcastReadBefore : before;

    // If a concurrent notification updated state after `beforeCountAt`, subtract only
    // `markedDirect` so newly arrived unread notifications are never clobbered to 0.
    const nextDirectUnread =
      existing && existing.updatedAt > beforeCountAt
        ? Math.max(remainingUnread, Math.max(0, existing.directUnreadCount - markedDirect))
        : remainingUnread;

    // Keep only non-expired broadcast read markers created strictly after `nextWatermark`.
    const txNow = db.now();
    const txCutoff = retentionCutoffIso(txNow);
    const keptEntries = (existing?.readBroadcastEntries ?? []).filter(
      (e) => e.createdAt > nextWatermark && isReadBroadcastEntryLive(e, txNow, txCutoff),
    );
    const keptIds = keptEntries.map((e) => e.id);

    tx.set(stateCol, user.uid, {
      id: user.uid,
      tenantId: DEFAULT_TENANT_ID,
      directUnreadCount: nextDirectUnread,
      broadcastReadBefore: nextWatermark,
      readBroadcastIds: keptIds,
      readBroadcastEntries: keptEntries,
      registeredEventIds: existing?.registeredEventIds ?? [],
      updatedAt: txNow,
    });
  });

  return { before };
}
