import "server-only";

import {
  COLLECTIONS,
  type Achievement,
  type Event,
  type Paper,
  type Person,
  type Project,
  type ResearchArea,
} from "@eee/schemas";

import { getDb } from "@/lib/db";

/**
 * Propagate a person's new display name to every document that embeds it.
 * Bounded per collection; a Cloud Function performs the same job in production
 * so a web timeout can never leave data half-renamed.
 */
export async function fanOutPersonRename(person: Pick<Person, "id" | "fullName" | "slug">) {
  const db = await getDb();
  const ref = { personId: person.id, name: person.fullName, slug: person.slug };
  const touched = { papers: 0, events: 0, projects: 0, achievements: 0, researchAreas: 0 };
  const LIMIT = 200;

  const papers = db.collection<Paper>(COLLECTIONS.papers);
  for (const p of await papers.query({
    where: [["authorIds", "array-contains", person.id]],
    limit: LIMIT,
  })) {
    await papers.update(p.id, {
      authors: p.authors.map((a) =>
        a.personId === person.id ? { ...a, name: person.fullName, slug: person.slug } : a,
      ),
    });
    touched.papers++;
  }

  const events = db.collection<Event>(COLLECTIONS.events);
  for (const e of await events.query({
    where: [["organizerIds", "array-contains", person.id]],
    limit: LIMIT,
  })) {
    await events.update(e.id, {
      organizers: e.organizers.map((o) => (o.personId === person.id ? ref : o)),
    });
    touched.events++;
  }

  const projects = db.collection<Project>(COLLECTIONS.projects);
  for (const pr of await projects.query({
    where: [["studentIds", "array-contains", person.id]],
    limit: LIMIT,
  })) {
    await projects.update(pr.id, {
      students: pr.students.map((s) => (s.personId === person.id ? ref : s)),
    });
    touched.projects++;
  }
  for (const pr of await projects.query({
    where: [["supervisorId", "==", person.id]],
    limit: LIMIT,
  })) {
    await projects.update(pr.id, { supervisor: ref });
    touched.projects++;
  }

  const achievements = db.collection<Achievement>(COLLECTIONS.achievements);
  for (const a of await achievements.query({
    where: [["recipientIds", "array-contains", person.id]],
    limit: LIMIT,
  })) {
    await achievements.update(a.id, {
      recipients: a.recipients.map((r) => (r.personId === person.id ? ref : r)),
    });
    touched.achievements++;
  }

  const areas = db.collection<ResearchArea>(COLLECTIONS.researchAreas);
  for (const r of await areas.query({ where: [["headPersonId", "==", person.id]], limit: 50 })) {
    await areas.update(r.id, { headName: person.fullName });
    touched.researchAreas++;
  }

  return touched;
}
