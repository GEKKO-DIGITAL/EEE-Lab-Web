import "server-only";

import { personToSearchDoc } from "@eee/search";
import {
  COLLECTIONS,
  getDhakaYear,
  isExtensionPauseActive,
  shouldAutoTransitionStudent,
  type Person,
  type PublicStats,
  type User,
} from "@eee/schemas";

import { writeAudit } from "@/features/audit/audit.repo";
import { revokeAllSessions, syncClaims } from "@/features/auth/service";
import { getUserByUid, updateUser } from "@/features/auth/users.repo";
import { getPersonById, updatePerson } from "@/features/people/people.repo";
import { upsertSearchDoc } from "@/features/search/search.repo";
import { saveStats } from "@/features/site/site.repo";
import { getDb } from "@/lib/db";

import {
  getGraduationRequest,
  getGraduationRequestsByPersonIds,
  updateGraduationRequest,
} from "./graduation.repo";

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
  await revokeAllSessions(user.uid);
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

/** Recount public headline numbers so Demo Mode and Firestore reflect transitions immediately. */
export async function recountPublicStats(): Promise<PublicStats> {
  const db = await getDb();
  const count = (name: string, where: Array<readonly [string, "==", unknown]> = []) =>
    db.collection<{ id: string }>(name).count({ where: [...where] });
  const [students, alumni, teachers, papers, events, projects, researchAreas] = await Promise.all([
    count(COLLECTIONS.people, [
      ["type", "==", "student"],
      ["visibility", "==", "public"],
    ]),
    count(COLLECTIONS.people, [
      ["type", "==", "alumni"],
      ["visibility", "==", "public"],
    ]),
    count(COLLECTIONS.people, [
      ["type", "==", "teacher"],
      ["visibility", "==", "public"],
    ]),
    count(COLLECTIONS.papers, [["status", "==", "published"]]),
    count(COLLECTIONS.events, [["status", "==", "published"]]),
    count(COLLECTIONS.projects, [["status", "==", "published"]]),
    count(COLLECTIONS.researchAreas, [["active", "==", true]]),
  ]);
  const stats: PublicStats = {
    students,
    alumni,
    teachers,
    papers,
    events,
    projects,
    researchAreas,
    updatedAt: new Date().toISOString(),
  };
  await saveStats(stats);
  return stats;
}

async function listOverdueStudents(currentYear: number): Promise<Person[]> {
  const db = await getDb();
  // Lower bound `>= 1950` excludes `null` consistently across both Firestore and MemoryDb
  // while using the composite index `(type ASC, graduationYear ASC)`.
  return db.collection<Person>(COLLECTIONS.people).query({
    where: [
      ["type", "==", "student"],
      ["graduationYear", ">=", 1950],
      ["graduationYear", "<", currentYear],
    ],
    orderBy: [["graduationYear", "asc"]],
    limit: 2000,
  });
}

export type AlumniTransitionPreview = {
  currentYear: number;
  overdueCount: number;
  eligibleCount: number;
  pausedCount: number;
};

/** Dry-run counts for the Master Control panel (no writes). */
export async function previewAlumniTransition(
  now: Date = new Date(),
): Promise<AlumniTransitionPreview> {
  const currentYear = getDhakaYear(now);
  const overdue = await listOverdueStudents(currentYear);
  const requests = await getGraduationRequestsByPersonIds(overdue.map((p) => p.id));
  let eligibleCount = 0;
  let pausedCount = 0;
  for (const person of overdue) {
    const req = requests.get(person.id) ?? null;
    if (shouldAutoTransitionStudent(person, req, now)) {
      eligibleCount++;
    } else if (
      person.graduationYear !== null &&
      isExtensionPauseActive(person.graduationYear, req, now)
    ) {
      pausedCount++;
    }
  }
  return {
    currentYear,
    overdueCount: overdue.length,
    eligibleCount,
    pausedCount,
  };
}

export type AlumniTransitionResult = {
  currentYear: number;
  transitionedPeople: number;
  transitionedAccounts: number;
  pausedExtensions: number;
  closedRequests: number;
};

/**
 * Execute an idempotent alumni transition pass across all overdue students.
 * Shared by the Master Control manual trigger and integration tests; mirrors
 * the exact logic of the nightly Cloud Function `transitionGraduatedStudentsDaily`.
 */
export async function runAlumniTransitionPass(
  actor: Pick<User, "uid" | "email" | "role" | "displayName">,
  now: Date = new Date(),
  meta: { ip?: string | null; userAgent?: string | null } = {},
): Promise<AlumniTransitionResult> {
  const currentYear = getDhakaYear(now);
  const nowIso = now.toISOString();
  const overdue = await listOverdueStudents(currentYear);
  const requests = await getGraduationRequestsByPersonIds(overdue.map((p) => p.id));

  let transitionedPeople = 0;
  let transitionedAccounts = 0;
  let pausedExtensions = 0;
  let closedRequests = 0;

  for (const person of overdue) {
    const req = requests.get(person.id) ?? null;
    if (!shouldAutoTransitionStudent(person, req, now)) {
      if (
        person.graduationYear !== null &&
        isExtensionPauseActive(person.graduationYear, req, now)
      ) {
        pausedExtensions++;
      }
      continue;
    }

    await updatePerson(person.id, { type: "alumni" });
    await upsertSearchDoc(
      personToSearchDoc({ ...person, type: "alumni", updatedAt: nowIso }, nowIso),
    );
    transitionedPeople++;

    if (req && req.status === "pending") {
      const closed = await closePendingGraduationRequest(person.id);
      if (closed) closedRequests++;
    }

    const synced = await syncLinkedRoleForPersonType(person, "alumni");
    if (synced) transitionedAccounts++;
  }

  if (transitionedPeople > 0) {
    await recountPublicStats();
    await writeAudit({
      actor,
      action: "people.alumni-transition",
      targetType: "person",
      targetId: `year-${currentYear}`,
      targetLabel: `Alumni transition (${transitionedPeople} moved)`,
      diff: {
        currentYear,
        transitionedPeople,
        transitionedAccounts,
        pausedExtensions,
        closedRequests,
      },
      ...meta,
    });
  }

  return {
    currentYear,
    transitionedPeople,
    transitionedAccounts,
    pausedExtensions,
    closedRequests,
  };
}
