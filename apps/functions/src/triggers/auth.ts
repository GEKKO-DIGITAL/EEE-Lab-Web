import { COLLECTIONS, type User } from "@eee/schemas";
import { logger } from "firebase-functions";
import * as v1 from "firebase-functions/v1";

import { db, docOf, nowIso } from "../lib/admin";
import { writeSystemAudit } from "../lib/audit";

/**
 * When an Auth account is deleted (console, GDPR request, or `data:hard-delete`),
 * drop its account record and detach the linked public profile so the profile
 * can be re-claimed later. Public content authored by the person is kept.
 */
export const onAuthUserDeleted = v1.auth.user().onDelete(async (authUser) => {
  const uid = authUser.uid;
  const userRef = db().collection(COLLECTIONS.users).doc(uid);
  const user = docOf<User & { id: string }>(await userRef.get());

  const batch = db().batch();
  if (user?.personId) {
    batch.update(db().collection(COLLECTIONS.people).doc(user.personId), {
      userUid: null,
      updatedAt: nowIso(),
    });
  }
  batch.delete(userRef);
  await batch.commit();

  logger.info("[auth] account cleaned up after deletion", {
    uid,
    hadPerson: Boolean(user?.personId),
  });
  await writeSystemAudit({
    action: "account.purge",
    targetType: "user",
    targetId: uid,
    targetLabel: user?.displayName ?? authUser.email ?? null,
    diff: { role: user?.role ?? null, personId: user?.personId ?? null },
  });
});
