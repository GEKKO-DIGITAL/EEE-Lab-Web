import { COLLECTIONS, type PublicStats } from "@eee/schemas";

import { db, FieldValue, nowIso } from "./admin";

export type StatKey = Exclude<keyof PublicStats, "updatedAt">;

const statsRef = () => db().collection(COLLECTIONS.stats).doc("public");

/** Exact recount from source collections, using aggregation queries (no document reads). */
export async function computeStats(): Promise<PublicStats> {
  const fs = db();
  const count = async (q: FirebaseFirestore.Query) => (await q.count().get()).data().count;
  const people = fs.collection(COLLECTIONS.people).where("visibility", "==", "public");
  const [students, alumni, teachers, papers, events, projects, researchAreas] = await Promise.all([
    count(people.where("type", "==", "student")),
    count(people.where("type", "==", "alumni")),
    count(people.where("type", "==", "teacher")),
    count(fs.collection(COLLECTIONS.papers).where("status", "==", "published")),
    count(fs.collection(COLLECTIONS.events).where("status", "==", "published")),
    count(fs.collection(COLLECTIONS.projects).where("status", "==", "published")),
    count(fs.collection(COLLECTIONS.researchAreas).where("active", "==", true)),
  ]);
  return {
    students,
    alumni,
    teachers,
    papers,
    events,
    projects,
    researchAreas,
    updatedAt: nowIso(),
  };
}

export async function readStats(): Promise<PublicStats | null> {
  const snap = await statsRef().get();
  return snap.exists ? (snap.data() as PublicStats) : null;
}

export async function writeStats(stats: PublicStats) {
  await statsRef().set(stats);
}

/**
 * Near-real-time nudge applied by document triggers. Triggers are at-least-once,
 * so a retry can double-apply; the hourly `computeStats` pass corrects drift.
 */
export async function bumpStat(key: StatKey, delta: 1 | -1) {
  await statsRef().set(
    { [key]: FieldValue.increment(delta), updatedAt: nowIso() },
    { merge: true },
  );
}

/** Maps a before/after pair to a +1/-1/0 change for one headline number. */
export function transition(wasCounted: boolean, isCounted: boolean): 1 | -1 | 0 {
  if (wasCounted === isCounted) return 0;
  return isCounted ? 1 : -1;
}
