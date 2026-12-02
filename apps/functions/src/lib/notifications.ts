import { createHash } from "node:crypto";

import {
  COLLECTIONS,
  DEFAULT_TENANT_ID,
  notificationExpiresAt,
  userNotificationSchema,
  type UserNotification,
} from "@eee/schemas";
import { logger } from "firebase-functions";

import { commitInChunks, db, FieldValue } from "./admin";

export function deterministicDirectNotificationId(recipientUid: string, dedupeKey: string): string {
  const hash = createHash("sha256")
    .update(`direct:${recipientUid}:${dedupeKey}`)
    .digest("base64url")
    .slice(0, 22);
  return `n_${hash}`;
}

export type AutoTransitionNotificationTarget = {
  uid: string;
  personId: string;
  graduationYear: number | null;
};

/**
 * Persists `graduation.auto_transitioned` notifications idempotently in Firestore
 * so transitioned students see the welcome update on their next visit.
 */
export async function emitAutoTransitionNotifications(
  targets: readonly AutoTransitionNotificationTarget[],
  nowIso: string,
): Promise<number> {
  if (targets.length === 0) return 0;

  const fs = db();
  const directCol = fs.collection(COLLECTIONS.userNotifications);
  const stateCol = fs.collection(COLLECTIONS.notificationState);
  let createdCount = 0;

  for (const target of targets) {
    try {
      const yearLabel = target.graduationYear ?? nowIso.slice(0, 4);
      const dedupeKey = `graduation:auto:${target.personId}:${yearLabel}`;
      const id = deterministicDirectNotificationId(target.uid, dedupeKey);

      const doc: UserNotification = userNotificationSchema.parse({
        id,
        tenantId: DEFAULT_TENANT_ID,
        recipientUid: target.uid,
        type: "graduation.auto_transitioned",
        category: "graduation",
        title: "Welcome to EEE Alumni",
        body: "Your account has transitioned from Student to Alumni based on your graduation year.",
        href: "/portal/profile",
        actorName: null,
        dedupeKey,
        read: false,
        readAt: null,
        createdAt: nowIso,
        expiresAt: notificationExpiresAt(nowIso),
      });

      const created = await fs.runTransaction(async (tx) => {
        const notifRef = directCol.doc(id);
        const existing = await tx.get(notifRef);
        if (existing.exists) return false;

        const stateRef = stateCol.doc(target.uid);
        const stateSnap = await tx.get(stateRef);
        const { id: _id, ...data } = doc;
        tx.set(notifRef, data);
        if (stateSnap.exists) {
          tx.update(stateRef, {
            directUnreadCount: FieldValue.increment(1),
            updatedAt: nowIso,
          });
        } else {
          tx.set(stateRef, {
            tenantId: DEFAULT_TENANT_ID,
            directUnreadCount: 1,
            broadcastReadBefore: nowIso,
            readBroadcastIds: [],
            readBroadcastEntries: [],
            registeredEventIds: [],
            updatedAt: nowIso,
          });
        }
        return true;
      });

      if (created) createdCount++;
    } catch (err) {
      logger.warn("[notifications] failed to emit auto-transition notification", {
        uid: target.uid,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return createdCount;
}

/**
 * Deletes expired direct and broadcast notification documents (`expiresAt < nowIso`)
 * in bounded batches (400 docs/page). Leaves `expiresAt >= nowIso` untouched.
 */
export async function purgeExpiredNotifications(
  nowIso: string,
  limits: { directMax?: number; broadcastMax?: number } = {},
): Promise<{ removedDirect: number; removedBroadcast: number }> {
  const fs = db();
  const purgeCol = async (col: string, max: number) => {
    let removed = 0;
    while (removed < max) {
      const snap = await fs
        .collection(col)
        .where("expiresAt", "<", nowIso)
        .orderBy("expiresAt", "asc")
        .limit(400)
        .get();
      if (snap.empty) break;
      await commitInChunks(snap.docs.map((d) => (b) => b.delete(d.ref)));
      removed += snap.size;
      if (snap.size < 400) break;
    }
    return removed;
  };

  const [removedDirect, removedBroadcast] = await Promise.all([
    purgeCol(COLLECTIONS.userNotifications, limits.directMax ?? 10_000),
    purgeCol(COLLECTIONS.broadcastNotifications, limits.broadcastMax ?? 5_000),
  ]);
  return { removedDirect, removedBroadcast };
}
