import "server-only";

import { COLLECTIONS, type ResearchArea, type ResearchAreaPublic } from "@eee/schemas";

import { CACHE_TAGS, CACHE_TTL, cachedRead } from "@/lib/cache";
import { getDb } from "@/lib/db";
import { resolveUrl } from "@/lib/storage";

async function col() {
  const db = await getDb();
  return db.collection<ResearchArea>(COLLECTIONS.researchAreas);
}

export function toResearchPublic(r: ResearchArea): ResearchAreaPublic {
  const { tenantId: _t, createdBy: _c, coverPath: _p, ...rest } = r;
  return rest;
}

export async function toResearchPublicWithCover(r: ResearchArea): Promise<ResearchAreaPublic> {
  return { ...toResearchPublic(r), coverUrl: await resolveUrl(r.coverPath) };
}

const listActiveResearchAreasCached = cachedRead(
  ["research-areas-active"],
  async (): Promise<ResearchAreaPublic[]> => {
    const c = await col();
    const rows = await c.query({
      where: [["active", "==", true]],
      orderBy: [["order", "asc"]],
      limit: 50,
    });
    return Promise.all(rows.map(toResearchPublicWithCover));
  },
  { tags: [CACHE_TAGS.research], revalidate: CACHE_TTL.catalog },
);

export async function listResearchAreas(
  opts: { includeInactive?: boolean } = {},
): Promise<ResearchAreaPublic[]> {
  if (!opts.includeInactive) return listActiveResearchAreasCached();
  const c = await col();
  const rows = await c.query({
    where: [],
    orderBy: [["order", "asc"]],
    limit: 50,
  });
  return Promise.all(rows.map(toResearchPublicWithCover));
}

const getResearchAreaBySlugCached = cachedRead(
  ["research-area-by-slug"],
  async (slug: string): Promise<ResearchArea | null> => {
    const rows = await (await col()).query({ where: [["slug", "==", slug]], limit: 1 });
    return rows[0] ?? null;
  },
  { tags: [CACHE_TAGS.research], revalidate: CACHE_TTL.catalog },
);

export async function getResearchAreaBySlug(slug: string): Promise<ResearchArea | null> {
  return getResearchAreaBySlugCached(slug);
}
export async function getResearchArea(id: string): Promise<ResearchArea | null> {
  return (await col()).get(id);
}
export async function getResearchAreasByIds(ids: string[]): Promise<ResearchArea[]> {
  if (ids.length === 0) return [];
  return (await col()).getMany([...new Set(ids)]);
}
export async function saveResearchArea(r: ResearchArea) {
  await (await col()).set(r.id, r);
}
export async function updateResearchArea(id: string, data: Partial<ResearchArea>) {
  const db = await getDb();
  await (await col()).update(id, { ...data, updatedAt: db.now() });
}
