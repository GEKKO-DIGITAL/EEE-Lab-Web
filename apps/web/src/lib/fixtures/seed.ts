import {
  achievementToSearchDoc,
  eventToSearchDoc,
  newsToSearchDoc,
  opportunityToSearchDoc,
  paperToSearchDoc,
  personToSearchDoc,
  projectToSearchDoc,
  researchAreaToSearchDoc,
} from "@eee/search";
import { COLLECTIONS, type SearchDoc } from "@eee/schemas";

import type { Db, WithId } from "@/lib/db/types";

import { buildLabDataset, type Dataset } from "./lab-dataset";

const BATCH_SIZE = 400;

async function writeAll<T extends WithId>(db: Db, path: string, rows: T[]) {
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = db.batch();
    const col = db.collection<T>(path);
    for (const row of rows.slice(i, i + BATCH_SIZE)) batch.set(col, row.id, row);
    await batch.commit();
  }
}

/**
 * Seed any Db (memory or Firestore) with the lab's starting data.
 * Idempotent: same ids every run, so re-seeding overwrites in place.
 */
export async function seedDatabase(db: Db, opts: { log?: boolean; dataset?: Dataset } = {}) {
  const log = opts.log ? (m: string) => console.info(`[seed] ${m}`) : () => {};
  const d = opts.dataset ?? buildLabDataset();
  const now = db.now();

  await writeAll(db, COLLECTIONS.researchAreas, d.researchAreas);
  log(`research areas: ${d.researchAreas.length}`);

  await writeAll(db, COLLECTIONS.people, d.people);
  log(`people: ${d.people.length}`);

  await writeAll(
    db,
    COLLECTIONS.users,
    d.users.map((u) => ({ ...u, id: u.uid })),
  );
  log(`users: ${d.users.length}`);

  await writeAll(db, COLLECTIONS.papers, d.papers);
  await writeAll(db, COLLECTIONS.events, d.events);
  await writeAll(db, COLLECTIONS.news, d.news);
  await writeAll(db, COLLECTIONS.projects, d.projects);
  await writeAll(db, COLLECTIONS.achievements, d.achievements);
  await writeAll(db, COLLECTIONS.opportunities, d.opportunities);
  await writeAll(db, COLLECTIONS.messages, d.messages);
  await writeAll(db, COLLECTIONS.auditLogs, d.auditLogs);
  log("content collections written");

  for (const album of d.albums) {
    const { photos, ...doc } = album;
    await db.collection(COLLECTIONS.galleryAlbums).set(doc.id, doc);
    await writeAll(db, `${COLLECTIONS.galleryAlbums}/${doc.id}/photos`, photos);
  }
  log(`albums: ${d.albums.length}`);

  await db.collection(COLLECTIONS.stats).set("public", { ...d.stats });
  await db.collection(COLLECTIONS.settings).set("site", { ...d.settings });

  const searchDocs: SearchDoc[] = [
    ...d.people.map((p) => personToSearchDoc(p, now)),
    ...d.papers.map((p) => paperToSearchDoc(p, now)),
    ...d.events.map((e) => eventToSearchDoc(e, now)),
    ...d.news.map((n) => newsToSearchDoc(n, now)),
    ...d.projects.map((p) => projectToSearchDoc(p, now)),
    ...d.researchAreas.map((r) => researchAreaToSearchDoc(r, now)),
    ...d.opportunities.map((o) => opportunityToSearchDoc(o, now)),
    ...d.achievements.map((a) => achievementToSearchDoc(a, now)),
  ].filter((x): x is SearchDoc => x !== null);
  await writeAll(db, COLLECTIONS.searchDocs, searchDocs);
  log(`search docs: ${searchDocs.length}`);

  return d;
}
