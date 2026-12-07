import "server-only";

import { personToSearchDoc } from "@eee/search";
import {
  COLLECTIONS,
  MIN_YEAR,
  previewGraduatedStudentsTransition,
  runGraduatedStudentsTransition,
  type GraduationRequest,
  type GraduationTransitionDeps,
  type GraduationTransitionPreview,
  type GraduationTransitionSummary,
  type Person,
  type SearchDoc,
  type User,
} from "@eee/schemas";

import { env } from "@/env";
import { writeAudit } from "@/features/audit/audit.repo";
import { revokeAllSessions, syncClaims } from "@/features/auth/service";
import { getUserByUid, updateUser } from "@/features/auth/users.repo";
import { emitDirectNotification } from "@/features/notifications/emit";
import { getPersonById, updatePerson } from "@/features/people/people.repo";
import { upsertSearchDoc } from "@/features/search/search.repo";
import { recountPublicStatsIfMemory } from "@/features/site/site.repo";
import { deleteField, getDb, inc } from "@/lib/db";
import { getRealtimeBus } from "@/lib/realtime/hub";

import {
  getGraduationRequest,
  getGraduationRequestsByPersonIds,
  updateGraduationRequest,
} from "./graduation.repo";

export type AlumniTransitionPreview = GraduationTransitionPreview;
export type AlumniTransitionResult = GraduationTransitionSummary;

/**
 * Keep a linked `users/{uid}.role` aligned when `people/{id}.type` moves between
 * `student` and `alumni`. Never downgrades staff roles (`teacher` and above) or
 * touches `pending` accounts.
 */
export async function syncLinkedRoleForPersonType(
  person: Pick<Person, "id" | "userUid">,
  nextType: Person["type"],
): Promise<boolean> {
  if (!person.userUid) return false;
  if (nextType !== "student" && nextType !== "alumni") return false;
  const user = await getUserByUid(person.userUid);
  if (!user) return false;
  if (user.role !== "student" && user.role !== "alumni") return false;
  if (user.role === nextType) return false;

  await updateUser(user.uid, { role: nextType });
  const updated = (await getUserByUid(user.uid))!;
  await syncClaims(updated);
  await revokeAllSessions(user.uid, { skipSocketRevoke: true });
  await emitDirectNotification({
    recipientUid: user.uid,
    type: "account.role_changed",
    category: "account",
    title: "Account role updated",
    body: `Your EEE portal role has been updated to ${nextType === "alumni" ? "Alumni" : "Student"}.`,
    href: "/portal/profile",
    dedupeKey: `person-type-role:${user.uid}:${nextType}:${updated.updatedAt}`,
  });
  getRealtimeBus().notifyRoleChanged(user.uid, nextType);
  return true;
}

/**
 * Keep a linked `people/{id}.type` aligned when an admin switches an account's role
 * between `student` and `alumni` in Accounts. Never rewrites `teacher` or `staff` profiles.
 */
export async function syncLinkedPersonForUserRole(
  user: Pick<User, "uid" | "personId">,
  nextRole: User["role"],
  now: string,
): Promise<boolean> {
  if (!user.personId) return false;
  if (nextRole !== "student" && nextRole !== "alumni") return false;
  const person = await getPersonById(user.personId);
  if (!person) return false;
  if (person.type !== "student" && person.type !== "alumni") return false;
  if (person.type === nextRole) return false;

  await updatePerson(person.id, { type: nextRole });
  await upsertSearchDoc(personToSearchDoc({ ...person, type: nextRole, updatedAt: now }, now));
  if (nextRole === "alumni") {
    await closePendingGraduationRequest(person.id);
  }
  return true;
}

/** Mark any open pending graduation request as `auto_completed` when a student becomes Alumni. */
export async function closePendingGraduationRequest(personId: string): Promise<boolean> {
  const existing = await getGraduationRequest(personId);
  if (!existing || existing.status !== "pending") return false;
  await updateGraduationRequest(personId, {
    status: "auto_completed",
    reviewedAt: new Date().toISOString(),
    reviewNote: existing.reviewNote ?? "Closed automatically upon transition to Alumni.",
  });
  return true;
}

/** Web `Db` adapter for the shared cursor-paginated, batched `runGraduatedStudentsTransition` pass. */
function createWebGraduationDeps(): GraduationTransitionDeps {
  return {
    async fetchOverduePage(currentYear, cursor, limit) {
      const db = await getDb();
      const startAfter = Array.isArray(cursor) ? cursor : undefined;
      // Lower bound `>= MIN_YEAR` excludes `null` consistently across both Firestore and MemoryDb
      // while using the composite index `(type ASC, graduationYear ASC)`.
      const people = await db.collection<Person>(COLLECTIONS.people).query({
        where: [
          ["type", "==", "student"],
          ["graduationYear", ">=", MIN_YEAR],
          ["graduationYear", "<", currentYear],
        ],
        orderBy: [["graduationYear", "asc"]],
        limit,
        startAfter,
      });
      const last = people.at(-1);
      return {
        people,
        nextCursor: last ? [last.graduationYear, last.id] : null,
        hasMore: people.length === limit,
      };
    },

    async fetchRequests(personIds) {
      return getGraduationRequestsByPersonIds(personIds);
    },

    async fetchUsers(uids) {
      if (uids.length === 0) return new Map();
      const db = await getDb();
      const rows = await db.collection<User & { id: string }>(COLLECTIONS.users).getMany(uids);
      return new Map(rows.map((u) => [u.uid, u]));
    },

    async fetchPendingAuthSyncUsers(limit, cursor) {
      const db = await getDb();
      const rows = await db.collection<User & { id: string }>(COLLECTIONS.users).query({
        where: [["authClaimsSyncPending", "==", true]],
        limit,
        startAfter: Array.isArray(cursor) ? cursor : undefined,
      });
      const last = rows.at(-1);
      return {
        users: rows.map((u) => ({
          uid: u.uid,
          tenantId: u.tenantId,
          status: u.status,
          role: u.role,
          personId: u.personId,
        })),
        nextCursor: last ? [last.id] : null,
        hasMore: rows.length === limit,
      };
    },

    async applyTransitions(updates, nowIso) {
      const db = await getDb();
      const peopleCol = db.collection<Person>(COLLECTIONS.people);
      const searchCol = db.collection<SearchDoc>(COLLECTIONS.searchDocs);
      const reqCol = db.collection<GraduationRequest>(COLLECTIONS.graduationRequests);
      const usersCol = db.collection<User & { id: string }>(COLLECTIONS.users);

      // Each update emits up to 4 writes; chunk by 100 updates (<= 400 writes/batch < 500 Firestore limit).
      const CHUNK = 100;
      for (let i = 0; i < updates.length; i += CHUNK) {
        const batch = db.batch();
        for (const u of updates.slice(i, i + CHUNK)) {
          batch.update(peopleCol, u.personId, { type: "alumni", updatedAt: nowIso });
          const searchDoc = personToSearchDoc(
            { ...u.person, type: "alumni", updatedAt: nowIso },
            nowIso,
          );
          if (searchDoc) {
            batch.set(searchCol, searchDoc.id, searchDoc);
          } else {
            batch.delete(searchCol, `person_${u.personId}`);
          }
          if (u.closePendingRequest) {
            batch.update(reqCol, u.personId, {
              status: "auto_completed",
              reviewedAt: nowIso,
              reviewNote:
                u.closePendingRequest.existingNote ??
                "Closed automatically upon transition to Alumni.",
              updatedAt: nowIso,
            });
          }
          if (u.promoteUserUid) {
            batch.update(usersCol, u.promoteUserUid, {
              role: "alumni",
              sessionVersion: inc(1),
              authClaimsSyncPending: true,
              updatedAt: nowIso,
            });
          }
        }
        await batch.commit();
        const promoted = updates.slice(i, i + CHUNK).filter((u) => Boolean(u.promoteUserUid));
        const NOTIFY_CONCURRENCY = 20;
        for (let k = 0; k < promoted.length; k += NOTIFY_CONCURRENCY) {
          await Promise.allSettled(
            promoted.slice(k, k + NOTIFY_CONCURRENCY).map(async (u) => {
              const uid = u.promoteUserUid!;
              await emitDirectNotification({
                recipientUid: uid,
                type: "graduation.auto_transitioned",
                category: "graduation",
                title: "Welcome to EEE Alumni",
                body: "Your account has transitioned from Student to Alumni based on your graduation year.",
                href: "/portal/profile",
                dedupeKey: `graduation:auto:${u.personId}:${u.person.graduationYear ?? nowIso.slice(0, 4)}`,
              });
              getRealtimeBus().notifyRoleChanged(uid, "alumni");
            }),
          );
        }
      }
    },

    async syncAuthForAlumni(target) {
      if (env.AUTH_MODE !== "firebase") return;
      const { adminAuth } = await import("@/lib/firebase/admin");
      await adminAuth.setCustomUserClaims(target.uid, {
        role: "alumni",
        status: target.status,
        tenantId: target.tenantId,
        personId: target.personId,
      });
      await adminAuth.revokeRefreshTokens(target.uid);
    },

    async clearAuthSyncPending(uid) {
      const db = await getDb();
      await db.collection<User & { id: string }>(COLLECTIONS.users).update(uid, {
        authClaimsSyncPending: deleteField(),
      });
    },

    onAuthSyncError(uid, err) {
      console.warn("[graduation] auth claim sync deferred for retry", {
        uid,
        error: err instanceof Error ? err.message : String(err),
      });
    },
  };
}

/** Mirror a just-promoted alumnus's role into Firebase Auth; on failure the retry flag stays set. */
export async function syncPromotedAlumniAuth(uid: string): Promise<void> {
  const user = await getUserByUid(uid);
  if (!user || user.role !== "alumni" || !user.personId) return;
  const deps = createWebGraduationDeps();
  try {
    await deps.syncAuthForAlumni({
      uid,
      tenantId: user.tenantId,
      status: user.status,
      personId: user.personId,
    });
    await deps.clearAuthSyncPending?.(uid);
  } catch (err) {
    deps.onAuthSyncError?.(uid, err);
  }
}

/** Dry-run counts for the Master Control panel (no writes), using the shared cursor scan. */
export async function previewAlumniTransition(
  now: Date = new Date(),
): Promise<AlumniTransitionPreview> {
  return previewGraduatedStudentsTransition(createWebGraduationDeps(), now);
}

/**
 * Execute the shared idempotent alumni transition pass across all overdue students.
 * Uses the exact same cursor-paginated, batched `@eee/schemas` runner as the nightly
 * Cloud Function `transitionGraduatedStudentsDaily`.
 */
export async function runAlumniTransitionPass(
  actor: Pick<User, "uid" | "email" | "role" | "displayName">,
  now: Date = new Date(),
  meta: { ip?: string | null; userAgent?: string | null } = {},
): Promise<AlumniTransitionResult> {
  const result = await runGraduatedStudentsTransition(createWebGraduationDeps(), now);

  if (result.transitionedPeople > 0) {
    await recountPublicStatsIfMemory();
  }
  if (result.transitionedPeople > 0 || result.retriedAuthSync > 0) {
    await writeAudit({
      actor,
      action: "people.alumni-transition",
      targetType: "person",
      targetId: `year-${result.currentYear}`,
      targetLabel: `Alumni transition (${result.transitionedPeople} moved)`,
      diff: {
        currentYear: result.currentYear,
        transitionedPeople: result.transitionedPeople,
        transitionedAccounts: result.transitionedAccounts,
        pausedExtensions: result.pausedExtensions,
        closedRequests: result.closedRequests,
        skippedAuthSync: result.skippedAuthSync,
        retriedAuthSync: result.retriedAuthSync,
        droppedAuthSync: result.droppedAuthSync,
      },
      ...meta,
    });
  }

  return result;
}
