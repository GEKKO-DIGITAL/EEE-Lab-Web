/**
 * Recompute every research area's `memberCount` (public people) and `paperCount`
 * (published papers) from the source documents.
 *
 *   pnpm --filter @eee/web recount:research --yes
 *
 * Idempotent. Point FIREBASE_* env at the target project before running.
 */
import { COLLECTIONS, type Paper, type Person } from "@eee/schemas";

import { initAdmin, requireConfirm } from "./_admin";

async function main() {
  const { firestore } = initAdmin();
  const project =
    process.env.FIREBASE_PROJECT_ID ??
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ??
    "(unknown project)";
  requireConfirm(`Recount research area members/papers in Firebase project "${project}"?`);
  const [areas, people, papers] = await Promise.all([
    firestore.collection(COLLECTIONS.researchAreas).get(),
    firestore.collection(COLLECTIONS.people).get(),
    firestore.collection(COLLECTIONS.papers).get(),
  ]);
  const members = new Map<string, number>();
  const paperCounts = new Map<string, number>();
  for (const d of people.docs) {
    const p = d.data() as Person;
    if (p.visibility !== "public") continue;
    for (const id of new Set(p.researchAreaIds ?? [])) members.set(id, (members.get(id) ?? 0) + 1);
  }
  for (const d of papers.docs) {
    const p = d.data() as Paper;
    if (p.status !== "published") continue;
    for (const id of new Set(p.researchAreaIds ?? []))
      paperCounts.set(id, (paperCounts.get(id) ?? 0) + 1);
  }
  let changed = 0;
  for (const d of areas.docs) {
    const memberCount = members.get(d.id) ?? 0;
    const paperCount = paperCounts.get(d.id) ?? 0;
    const cur = d.data();
    const label = String(cur.name ?? d.id);
    if (cur.memberCount === memberCount && cur.paperCount === paperCount) {
      console.info(`  = ${label}: ${memberCount} people, ${paperCount} papers`);
      continue;
    }
    await d.ref.update({ memberCount, paperCount, updatedAt: new Date().toISOString() });
    changed++;
    console.info(
      `  ~ ${label}: ${cur.memberCount ?? 0}â†’${memberCount} people, ${cur.paperCount ?? 0}â†’${paperCount} papers`,
    );
  }
  console.info(`[recount] ${project}: ${changed} of ${areas.size} areas updated.`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
