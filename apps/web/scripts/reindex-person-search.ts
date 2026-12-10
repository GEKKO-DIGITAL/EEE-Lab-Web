/**
 * Rebuild every person's `searchDocs/person_{id}` entry from the current projection
 * (`personToSearchDoc`), which no longer indexes student-ID or email prefixes.
 *
 *   pnpm --filter @eee/web reindex:people --yes
 *
 * Idempotent. Point FIREBASE_* env at the target project before running.
 */
import { COLLECTIONS, type Person } from "@eee/schemas";
import { personToSearchDoc } from "@eee/search";

import { initAdmin, requireConfirm } from "./_admin";

async function main() {
  const { firestore } = initAdmin();
  const project =
    process.env.FIREBASE_PROJECT_ID ??
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ??
    "(unknown project)";
  requireConfirm(`Rebuild person search docs in Firebase project "${project}"?`);
  const snap = await firestore.collection(COLLECTIONS.people).get();
  const now = new Date().toISOString();
  let written = 0;
  let removed = 0;
  let batch = firestore.batch();
  let ops = 0;
  for (const doc of snap.docs) {
    const person = { id: doc.id, ...doc.data() } as Person;
    const ref = firestore.collection(COLLECTIONS.searchDocs).doc(`person_${doc.id}`);
    const next = personToSearchDoc(person, now);
    if (next) {
      batch.set(ref, next);
      written++;
    } else {
      batch.delete(ref);
      removed++;
    }
    if (++ops === 400) {
      await batch.commit();
      batch = firestore.batch();
      ops = 0;
    }
  }
  if (ops > 0) await batch.commit();
  console.info(`[reindex] ${project}: ${written} person docs written, ${removed} removed.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
