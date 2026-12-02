import {
  COLLECTIONS,
  type Achievement,
  type Event,
  type Paper,
  type Person,
  type Project,
} from "@eee/schemas";
import { logger } from "firebase-functions";

import { commitInChunks, db } from "./admin";

type PersonRef = { personId: string; name: string; slug: string };

/**
 * Propagate a renamed person into every document that embeds their name.
 * Unlike the web's bounded version this walks each collection to completion,
 * so a profile with hundreds of papers still ends up consistent.
 */
export async function fanOutPersonRename(person: Pick<Person, "id" | "fullName" | "slug">) {
  const ref: PersonRef = { personId: person.id, name: person.fullName, slug: person.slug };
  const swap = <R extends { personId?: string | null }>(list: R[]) =>
    list.map((r) => (r.personId === person.id ? { ...r, ...ref } : r));
  const ops: Array<(b: FirebaseFirestore.WriteBatch) => void> = [];
  const touched = { papers: 0, events: 0, projects: 0, achievements: 0, researchAreas: 0 };
  const fs = db();

  const walk = async <T extends { id: string }>(
    col: string,
    build: (q: FirebaseFirestore.Query) => FirebaseFirestore.Query,
    patch: (doc: T) => Record<string, unknown>,
    key: keyof typeof touched,
  ) => {
    let last: FirebaseFirestore.QueryDocumentSnapshot | null = null;
    for (;;) {
      let q = build(fs.collection(col)).limit(300);
      if (last) q = q.startAfter(last);
      const snap = await q.get();
      for (const d of snap.docs) {
        const data = { ...(d.data() as Omit<T, "id">), id: d.id } as T;
        ops.push((b) => b.update(d.ref, patch(data)));
        touched[key]++;
      }
      if (snap.size < 300) break;
      last = snap.docs[snap.size - 1] ?? null;
    }
  };

  await walk<Paper>(
    COLLECTIONS.papers,
    (q) => q.where("authorIds", "array-contains", person.id),
    (p) => ({ authors: swap(p.authors) }),
    "papers",
  );
  await walk<Event>(
    COLLECTIONS.events,
    (q) => q.where("organizerIds", "array-contains", person.id),
    (e) => ({ organizers: swap(e.organizers) }),
    "events",
  );
  await walk<Project>(
    COLLECTIONS.projects,
    (q) => q.where("studentIds", "array-contains", person.id),
    (p) => ({ students: swap(p.students) }),
    "projects",
  );
  await walk<Project>(
    COLLECTIONS.projects,
    (q) => q.where("supervisorId", "==", person.id),
    () => ({ supervisor: ref }),
    "projects",
  );
  await walk<Achievement>(
    COLLECTIONS.achievements,
    (q) => q.where("recipientIds", "array-contains", person.id),
    (a) => ({ recipients: swap(a.recipients) }),
    "achievements",
  );
  await walk(
    COLLECTIONS.researchAreas,
    (q) => q.where("headPersonId", "==", person.id),
    () => ({ headName: person.fullName }),
    "researchAreas",
  );

  await commitInChunks(ops);
  logger.info("[fanout] person rename propagated", { personId: person.id, ...touched });
  return touched;
}
