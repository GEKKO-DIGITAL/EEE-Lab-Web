import {
  COLLECTIONS,
  getDhakaYear,
  isExtensionPauseActive,
  shouldAutoTransitionStudent,
  type GraduationRequest,
  type Person,
  type User,
} from "@eee/schemas";
import { logger } from "firebase-functions";

import { app, commitInChunks, db, docOf, FieldValue } from "./admin";

export type GraduationTransitionSummary = {
  currentYear: number;
  transitionedPeople: number;
  transitionedAccounts: number;
  pausedExtensions: number;
  closedRequests: number;
  skippedAuthSync: number;
};

export type GraduationTransitionDeps = {
  fetchOverduePage: (
    currentYear: number,
    cursor: unknown,
    limit: number,
  ) => Promise<{ people: Person[]; nextCursor: unknown; hasMore: boolean }>;
  fetchRequests: (personIds: string[]) => Promise<Map<string, GraduationRequest>>;
  fetchUsers: (uids: string[]) => Promise<Map<string, User>>;
  applyTransitions: (
    updates: Array<{
      personId: string;
      closePendingRequest: { existingNote: string | null } | null;
      promoteUserUid: string | null;
    }>,
    nowIso: string,
  ) => Promise<void>;
  syncAuthForAlumni: (target: {
    uid: string;
    tenantId: string;
    status: User["status"];
    personId: string;
  }) => Promise<void>;
};

const PAGE_SIZE = 400;
const MAX_DOCS_PER_RUN = 5000;

/**
 * Core idempotent alumni transition pass executed by `transitionGraduatedStudentsDaily`.
 * Separated from Firebase SDK wiring so every edge case (pagination past paused students,
 * staff role protection, directory-only students, and isolated Auth failures) is unit-tested.
 */
export async function runGraduatedStudentsTransition(
  deps: GraduationTransitionDeps,
  now: Date = new Date(),
): Promise<GraduationTransitionSummary> {
  const currentYear = getDhakaYear(now);
  const nowIso = now.toISOString();

  let cursor: unknown = null;
  let scanned = 0;
  let transitionedPeople = 0;
  let transitionedAccounts = 0;
  let pausedExtensions = 0;
  let closedRequests = 0;
  let skippedAuthSync = 0;

  while (scanned < MAX_DOCS_PER_RUN) {
    const page = await deps.fetchOverduePage(currentYear, cursor, PAGE_SIZE);
    if (page.people.length === 0) break;
    scanned += page.people.length;

    const personIds = page.people.map((p) => p.id);
    const uids = Array.from(
      new Set(page.people.map((p) => p.userUid).filter((u): u is string => Boolean(u))),
    );
    const [requests, users] = await Promise.all([
      deps.fetchRequests(personIds),
      deps.fetchUsers(uids),
    ]);

    const updates: Array<{
      personId: string;
      closePendingRequest: { existingNote: string | null } | null;
      promoteUserUid: string | null;
    }> = [];
    const authTargets: Array<{
      uid: string;
      tenantId: string;
      status: User["status"];
      personId: string;
    }> = [];

    for (const person of page.people) {
      const req = requests.get(person.id) ?? null;
      if (!shouldAutoTransitionStudent(person, req, now)) {
        if (person.graduationYear !== null && isExtensionPauseActive(person.graduationYear, req, now)) {
          pausedExtensions++;
        }
        continue;
      }

      const linkedUser = person.userUid ? (users.get(person.userUid) ?? null) : null;
      // Only promote accounts currently holding the `student` role; never demote staff/admins.
      const shouldPromoteAccount = Boolean(linkedUser && linkedUser.role === "student");

      updates.push({
        personId: person.id,
        closePendingRequest:
          req && req.status === "pending" ? { existingNote: req.reviewNote } : null,
        promoteUserUid: shouldPromoteAccount && linkedUser ? linkedUser.uid : null,
      });

      if (shouldPromoteAccount && linkedUser) {
        authTargets.push({
          uid: linkedUser.uid,
          tenantId: linkedUser.tenantId,
          status: linkedUser.status,
          personId: person.id,
        });
      }
    }

    if (updates.length > 0) {
      await deps.applyTransitions(updates, nowIso);
      transitionedPeople += updates.length;
      closedRequests += updates.filter((u) => u.closePendingRequest !== null).length;
      transitionedAccounts += authTargets.length;
    }

    for (const target of authTargets) {
      try {
        await deps.syncAuthForAlumni(target);
      } catch (err) {
        skippedAuthSync++;
        logger.warn("[graduation] auth claim sync skipped for user", {
          uid: target.uid,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    if (!page.hasMore) break;
    cursor = page.nextCursor;
  }

  return {
    currentYear,
    transitionedPeople,
    transitionedAccounts,
    pausedExtensions,
    closedRequests,
    skippedAuthSync,
  };
}

/** Production Firestore + Firebase Auth adapter for `runGraduatedStudentsTransition`. */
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
        .where("graduationYear", ">=", 1950)
        .where("graduationYear", "<", currentYear)
        .orderBy("graduationYear", "asc")
        .limit(limit);
      if (cursor) {
        q = q.startAfter(cursor as FirebaseFirestore.QueryDocumentSnapshot);
      }
      const snap = await q.get();
      const people = snap.docs
        .map((d) => docOf<Person>(d))
        .filter((p): p is Person => p !== null);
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

    async applyTransitions(updates, nowIso) {
      const ops: Array<(b: FirebaseFirestore.WriteBatch) => void> = [];
      for (const u of updates) {
        const personRef = db().collection(COLLECTIONS.people).doc(u.personId);
        ops.push((b) => b.update(personRef, { type: "alumni", updatedAt: nowIso }));

        if (u.closePendingRequest) {
          const reqRef = db().collection(COLLECTIONS.graduationRequests).doc(u.personId);
          ops.push((b) =>
            b.update(reqRef, {
              status: "auto_completed",
              reviewedAt: nowIso,
              reviewNote:
                u.closePendingRequest?.existingNote ??
                "Closed automatically upon scheduled transition to Alumni.",
              updatedAt: nowIso,
            }),
          );
        }

        if (u.promoteUserUid) {
          const userRef = db().collection(COLLECTIONS.users).doc(u.promoteUserUid);
          ops.push((b) =>
            b.update(userRef, {
              role: "alumni",
              sessionVersion: FieldValue.increment(1),
              updatedAt: nowIso,
            }),
          );
        }
      }
      await commitInChunks(ops);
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
  };
}
