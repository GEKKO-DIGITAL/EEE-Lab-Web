import "server-only";

import {
  COLLECTIONS,
  type Achievement,
  type AchievementKind,
  type AchievementPublic,
  type Page,
} from "@eee/schemas";

import { CACHE_TAGS, CACHE_TTL, cachedRead } from "@/lib/cache";
import { getDb, pageSpec, toPage, type OrderBy, type Where } from "@/lib/db";

const ORDER: OrderBy[] = [
  ["year", "desc"],
  ["createdAt", "desc"],
];
/** Admin list with drafts (no status equality) — avoids a missing year+createdAt composite. */
const ORDER_ALL: OrderBy[] = [["createdAt", "desc"]];

async function col() {
  const db = await getDb();
  return db.collection<Achievement>(COLLECTIONS.achievements);
}

export function toAchievementPublic(a: Achievement): AchievementPublic {
  const { tenantId: _t, createdBy: _c, ...rest } = a;
  return rest;
}

async function runListAchievements(params: {
  kind?: AchievementKind | null;
  limit: number;
  cursor?: string | null;
  includeDrafts?: boolean;
}): Promise<Page<AchievementPublic>> {
  const c = await col();
  const where: Where[] = params.includeDrafts ? [] : [["status", "==", "published"]];
  if (params.kind) where.push(["kind", "==", params.kind]);
  // Admin includeDrafts drops the status equality; use createdAt-only order until composites deploy.
  const order = params.includeDrafts ? ORDER_ALL : ORDER;
  const rows = await c.query(pageSpec({ where, orderBy: order }, params.limit, params.cursor));
  return toPage(rows, params.limit, order, toAchievementPublic);
}

const listPublishedAchievementsCached = cachedRead(
  ["achievements-list-published"],
  async (kind: string, limit: number, cursor: string): Promise<Page<AchievementPublic>> =>
    runListAchievements({
      kind: (kind || null) as AchievementKind | null,
      limit,
      cursor: cursor || null,
      includeDrafts: false,
    }),
  {
    tags: [CACHE_TAGS.achievements, CACHE_TAGS.achievementsList],
    revalidate: CACHE_TTL.catalog,
  },
);

export async function listAchievements(params: {
  kind?: AchievementKind | null;
  limit: number;
  cursor?: string | null;
  includeDrafts?: boolean;
}): Promise<Page<AchievementPublic>> {
  if (!params.includeDrafts) {
    return listPublishedAchievementsCached(params.kind ?? "", params.limit, params.cursor ?? "");
  }
  return runListAchievements(params);
}

const listAchievementsForPersonCached = cachedRead(
  ["achievements-by-person"],
  async (personId: string): Promise<AchievementPublic[]> => {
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
  },
  { tags: [CACHE_TAGS.achievements], revalidate: CACHE_TTL.catalog },
);

export async function listAchievementsForPerson(personId: string): Promise<AchievementPublic[]> {
  return listAchievementsForPersonCached(personId);
}

const listFeaturedAchievementsCached = cachedRead(
  ["achievements-featured"],
  async (limit: number): Promise<AchievementPublic[]> => {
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
  },
  {
    tags: [CACHE_TAGS.achievements, CACHE_TAGS.achievementsFeatured],
    revalidate: CACHE_TTL.catalog,
  },
);

export async function listFeaturedAchievements(limit = 3): Promise<AchievementPublic[]> {
  return listFeaturedAchievementsCached(limit);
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
