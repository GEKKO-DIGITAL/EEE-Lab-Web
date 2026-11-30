import {
  COLLECTIONS,
  MIN_YEAR,
  runGraduatedStudentsTransition,
  type GraduationAuthSyncTarget,
  type GraduationRequest,
  type GraduationTransitionDeps,
  type GraduationTransitionSummary,
  type Person,
  type User,
} from "@eee/schemas";
import { logger } from "firebase-functions";

import { app, db, docOf, FieldValue } from "./admin";
import { emitAutoTransitionNotifications } from "./notifications";

export {
  runGraduatedStudentsTransition,
  type GraduationAuthSyncTarget,
  type GraduationTransitionDeps,
  type GraduationTransitionSummary,
};

/** Production Firestore + Firebase Auth adapter for the shared `runGraduatedStudentsTransition` pass. */
export function createFirestoreGraduationDeps(): GraduationTransitionDeps {
  let cachedAuth: import("firebase-admin/auth").Auth | null = null;
  async function getAdminAuth() {
    if (!cachedAuth) {
      const { getAuth } = await import("firebase-admin/auth");
      cachedAuth = getAuth(app());
    }
    return cachedAuth;
  }

  return {
    async fetchOverduePage(currentYear, cursor, limit) {
      let q = db()
        .collection(COLLECTIONS.people)
        .where("type", "==", "student")
        .where("graduationYear", ">=", MIN_YEAR)
        .where("graduationYear", "<", currentYear)
        .orderBy("graduationYear", "asc")
        .limit(limit);
      if (cursor) {
        q = q.startAfter(cursor as FirebaseFirestore.QueryDocumentSnapshot);
      }
      const snap = await q.get();
      const people = snap.docs.map((d) => docOf<Person>(d)).filter((p): p is Person => p !== null);
      return {
        people,
        nextCursor: snap.docs.at(-1) ?? null,
        hasMore: snap.size === limit,
      };
    },

    async fetchRequests(personIds) {
      if (personIds.length === 0) return new Map();
      const refs = personIds.map((id) => db().collection(COLLECTIONS.graduationRequests).doc(id));
      const snaps = await db().getAll(...refs);
      const out = new Map<string, GraduationRequest>();
      for (const s of snaps) {
        const doc = docOf<GraduationRequest>(s);
        if (doc) out.set(doc.personId, doc);
      }
      return out;
    },

    async fetchUsers(uids) {
      if (uids.length === 0) return new Map();
      const refs = uids.map((uid) => db().collection(COLLECTIONS.users).doc(uid));
      const snaps = await db().getAll(...refs);
      const out = new Map<string, User>();
      for (const s of snaps) {
        const doc = docOf<User & { id: string }>(s);
        if (doc) out.set(doc.uid, doc);
      }
      return out;
    },

    async fetchPendingAuthSyncUsers(limit, cursor) {
      let q = db()
        .collection(COLLECTIONS.users)
        .where("authClaimsSyncPending", "==", true)
        .orderBy("__name__")
        .limit(limit);
      if (typeof cursor === "string") q = q.startAfter(cursor);
      const snap = await q.get();
      const users = snap.docs
        .map((d) => docOf<User & { id: string }>(d))
        .filter((u): u is User & { id: string } => u !== null)
        .map((u) => ({
          uid: u.uid,
          tenantId: u.tenantId,
          status: u.status,
          role: u.role,
          personId: u.personId,
        }));
      return { users, nextCursor: snap.docs.at(-1)?.id ?? null, hasMore: snap.size === limit };
    },

    async applyTransitions(updates, nowIso) {
      // Chunk by student (<= 100 updates * 3 ops = <= 300 writes/batch < 500 Firestore limit)
      // so a single student's `people`, `graduationRequests`, and `users` writes always commit atomically.
      const CHUNK = 100;
      for (let i = 0; i < updates.length; i += CHUNK) {
        const batch = db().batch();
        for (const u of updates.slice(i, i + CHUNK)) {
          const personRef = db().collection(COLLECTIONS.people).doc(u.personId);
          batch.update(personRef, { type: "alumni", updatedAt: nowIso });

          if (u.closePendingRequest) {
            const reqRef = db().collection(COLLECTIONS.graduationRequests).doc(u.personId);
            batch.update(reqRef, {
              status: "auto_completed",
              reviewedAt: nowIso,
              reviewNote:
                u.closePendingRequest.existingNote ??
                "Closed automatically upon scheduled transition to Alumni.",
              updatedAt: nowIso,
            });
          }

          if (u.promoteUserUid) {
            const userRef = db().collection(COLLECTIONS.users).doc(u.promoteUserUid);
            batch.update(userRef, {
              role: "alumni",
              sessionVersion: FieldValue.increment(1),
              authClaimsSyncPending: true,
              updatedAt: nowIso,
            });
          }
        }
        await batch.commit();

        const notifyTargets = updates
          .slice(i, i + CHUNK)
          .filter((u): u is typeof u & { promoteUserUid: string } => Boolean(u.promoteUserUid))
          .map((u) => ({
            uid: u.promoteUserUid,
            personId: u.personId,
            graduationYear: u.person.graduationYear,
          }));
        if (notifyTargets.length > 0) {
          await emitAutoTransitionNotifications(notifyTargets, nowIso);
        }
      }
    },

    async syncAuthForAlumni(target) {
      const auth = await getAdminAuth();
      await auth.setCustomUserClaims(target.uid, {
        role: "alumni",
        status: target.status,
        tenantId: target.tenantId,
        personId: target.personId,
      });
      await auth.revokeRefreshTokens(target.uid);
    },

    async clearAuthSyncPending(uid) {
      await db().collection(COLLECTIONS.users).doc(uid).update({
        authClaimsSyncPending: FieldValue.delete(),
      });
    },

    onAuthSyncError(uid, err) {
      logger.warn("[graduation] auth claim sync deferred for retry", {
        uid,
        error: err instanceof Error ? err.message : String(err),
      });
    },
  };
}
