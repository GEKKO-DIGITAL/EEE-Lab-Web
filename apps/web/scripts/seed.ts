/**
 * Seed Firestore with the deterministic fixture dataset.
 *
 *   pnpm seed --dry-run            # print counts only
 *   pnpm seed --yes                # write to the configured project
 *   pnpm seed --yes --seed 42      # different faker seed
 *
 * Point FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 at the emulator to seed locally.
 * Users are written to the `users` collection only; Firebase Auth accounts are
 * created on first real sign-in (or via `bootstrap:masteradmin`).
 */
import { generateDataset } from "../src/lib/fixtures/generate";
import { seedDatabase } from "../src/lib/fixtures/seed";
import { arg, hasFlag, initAdmin, requireConfirm } from "./_admin";

async function main() {
  const seed = Number(arg("seed") ?? 7);
  const dataset = generateDataset(seed);
  const counts = {
    researchAreas: dataset.researchAreas.length,
    people: dataset.people.length,
    users: dataset.users.length,
    papers: dataset.papers.length,
    events: dataset.events.length,
    news: dataset.news.length,
    projects: dataset.projects.length,
    achievements: dataset.achievements.length,
    albums: dataset.albums.length,
    opportunities: dataset.opportunities.length,
    messages: dataset.messages.length,
  };
  // eslint-disable-next-line no-console -- CLI output
  console.table(counts);

  if (hasFlag("dry-run")) return;

  const target = process.env.FIRESTORE_EMULATOR_HOST
    ? `emulator ${process.env.FIRESTORE_EMULATOR_HOST}`
    : `project ${process.env.FIREBASE_PROJECT_ID ?? process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "(ADC default)"}`;
  requireConfirm(
    `About to write fixtures to Firestore ${target}. This overwrites documents with the same ids.`,
  );

  const { firestore } = initAdmin();
  const { FirestoreDb } = await import("../src/lib/db/firestore");
  const db = new FirestoreDb(firestore);
  await seedDatabase(db, { log: true, dataset });
  console.info("[seed] done");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
