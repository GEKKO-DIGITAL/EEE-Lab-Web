import "server-only";

import {
  batchRoom,
  COLLECTIONS,
  eventRoom,
  isNotificationRole,
  MAX_USER_EVENT_ROOMS,
  roleRoom,
  type NotificationRole,
  type NotificationState,
  type User,
} from "@eee/schemas";

import { getPeopleByIds, getPersonById } from "@/features/people/people.repo";
import { getDb } from "@/lib/db";

import { getNotificationState } from "./notifications.repo";

type UserRow = User & { id: string };
export type ActiveNotificationUser = User & { role: NotificationRole };

/**
 * Resolves the exact broadcast rooms a Student/Alumni/Teacher belongs to:
 * `role:<role>`, optional `batch:<norm>`, and up to 20 active `event:<id>` rooms stored on
 * `notificationState/{uid}.registeredEventIds` (0–1 point reads instead of scanning events).
 */
export async function resolveUserBroadcastRooms(
  user: ActiveNotificationUser,
  providedState?: NotificationState,
): Promise<string[]> {
  const rooms = new Set<string>([roleRoom(user.role)]);

  const [person, state] = await Promise.all([
    user.personId ? getPersonById(user.personId) : Promise.resolve(null),
    providedState ? Promise.resolve(providedState) : getNotificationState(user),
  ]);

  const bRoom = batchRoom(person?.batch);
  if (bRoom) rooms.add(bRoom);

  for (const eventId of (state.registeredEventIds ?? []).slice(-MAX_USER_EVENT_ROOMS)) {
    rooms.add(eventRoom(eventId));
  }

  return [...rooms];
}

/**
 * Resolves active Student/Alumni/Teacher accounts linked to the given directory personIds.
 * Uses batched reads (`getPeopleByIds` + `getMany`) — zero queries inside loops.
 * Strictly excludes Admins, Staff, Pending, and Suspended accounts.
 */
export async function resolveNotificationUsersFromPersonIds(
  personIds: readonly string[],
  opts: { excludeUid?: string | null } = {},
): Promise<ActiveNotificationUser[]> {
  const uniqueIds = [...new Set(personIds.filter((id) => id.trim().length > 0))];
  if (uniqueIds.length === 0) return [];

  const people = await getPeopleByIds(uniqueIds);
  const uids = [
    ...new Set(
      people.map((p) => p.userUid).filter((uid): uid is string => !!uid && uid !== opts.excludeUid),
    ),
  ];
  if (uids.length === 0) return [];

  const db = await getDb();
  const rows = await db.collection<UserRow>(COLLECTIONS.users).getMany(uids);
  return rows.flatMap((row) => {
    const { id: _id, ...user } = row;
    if (user.status !== "active" || !isNotificationRole(user.role)) return [];
    return [user as ActiveNotificationUser];
  });
}

/** Loads a single user if and only if they are an active Student, Alumni, or Teacher. */
export async function getActiveNotificationUser(
  uid: string | null | undefined,
  opts: { excludeUid?: string | null } = {},
): Promise<ActiveNotificationUser | null> {
  if (!uid || uid === opts.excludeUid) return null;
  const db = await getDb();
  const row = await db.collection<UserRow>(COLLECTIONS.users).get(uid);
  if (!row) return null;
  const { id: _id, ...user } = row;
  if (user.status !== "active" || !isNotificationRole(user.role)) return null;
  return user as ActiveNotificationUser;
}
