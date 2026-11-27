import "server-only";

import {
  COLLECTIONS,
  type Achievement,
  type AchievementKind,
  type AchievementPublic,
  type Page,
} from "@eee/schemas";

import { getDb, pageSpec, toPage, type OrderBy, type Where } from "@/lib/db";

const ORDER: OrderBy[] = [
  ["year", "desc"],
  ["createdAt", "desc"],
];

async function col() {
  const db = await getDb();
  return db.collection<Achievement>(COLLECTIONS.achievements);
}

export function toAchievementPublic(a: Achievement): AchievementPublic {
  const { tenantId: _t, createdBy: _c, ...rest } = a;
  return rest;
}

export async function listAchievements(params: {
  kind?: AchievementKind | null;
  limit: number;
  cursor?: string | null;
  includeDrafts?: boolean;
}): Promise<Page<AchievementPublic>> {
  const c = await col();
  const where: Where[] = params.includeDrafts ? [] : [["status", "==", "published"]];
  if (params.kind) where.push(["kind", "==", params.kind]);
  const rows = await c.query(pageSpec({ where, orderBy: ORDER }, params.limit, params.cursor));
  return toPage(rows, params.limit, ORDER, toAchievementPublic);
}

export async function listAchievementsForPerson(personId: string): Promise<AchievementPublic[]> {
  const c = await col();
  const rows = await c.query({
    where: [
      ["status", "==", "published"],
      ["recipientIds", "array-contains", personId],
    ],
    orderBy: ORDER,
    limit: 50,
  });
  return rows.map(toAchievementPublic);
}

export async function listFeaturedAchievements(limit = 3): Promise<AchievementPublic[]> {
  const c = await col();
  const rows = await c.query({
    where: [
      ["status", "==", "published"],
      ["featured", "==", true],
    ],
    orderBy: ORDER,
    limit,
  });
  return rows.map(toAchievementPublic);
}

export async function getAchievement(id: string) {
  return (await col()).get(id);
}
export async function saveAchievement(a: Achievement) {
  await (await col()).set(a.id, a);
}
export async function deleteAchievement(id: string) {
  await (await col()).delete(id);
}
