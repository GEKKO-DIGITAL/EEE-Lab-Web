import "server-only";

import type { Role } from "@eee/rbac";
import {
  COLLECTIONS,
  type News,
  type NewsAudience,
  type NewsPublic,
  type Page,
  type PublishStatus,
} from "@eee/schemas";

import { getDb, pageSpec, toPage, type OrderBy, type Where } from "@/lib/db";
import { resolveUrl } from "@/lib/storage";

const ORDER: OrderBy[] = [["publishedAt", "desc"]];

async function col() {
  const db = await getDb();
  return db.collection<News>(COLLECTIONS.news);
}

export async function toNewsPublic(n: News): Promise<NewsPublic> {
  const { searchTokens: _s, tenantId: _t, createdBy: _c, coverPath, ...rest } = n;
  const coverUrl = await resolveUrl(coverPath).catch((err) => {
    console.error("[news] failed to resolve cover url", { id: n.id, err });
    return null;
  });
  return { ...rest, coverUrl };
}

/** Which audiences a role may read. */
export function audiencesFor(role: Role | null): NewsAudience[] {
  if (!role || role === "pending") return ["public"];
  if (role === "student") return ["public", "members", "students"];
  if (role === "alumni") return ["public", "members", "alumni"];
  return ["public", "members", "students", "alumni"];
}

export type NewsListParams = {
  role: Role | null;
  kind?: News["kind"] | null;
  audience?: NewsAudience | null;
  limit: number;
  cursor?: string | null;
  status?: PublishStatus | "all";
};

export async function listNews(params: NewsListParams): Promise<Page<NewsPublic>> {
  const c = await col();
  const where: Where[] = [];
  const status = params.status ?? "published";
  if (status !== "all") where.push(["status", "==", status]);
  const allowed = audiencesFor(params.role);
  if (params.audience && allowed.includes(params.audience))
    where.push(["audience", "==", params.audience]);
  else where.push(["audience", "in", allowed]);
  if (params.kind) where.push(["kind", "==", params.kind]);
  const order: OrderBy[] = status === "published" ? ORDER : [["updatedAt", "desc"]];
  const rows = await c.query(pageSpec({ where, orderBy: order }, params.limit, params.cursor));
  const page = toPage(rows, params.limit, order);
  return { ...page, items: await Promise.all(page.items.map(toNewsPublic)) };
}

export async function listPinnedNews(role: Role | null, limit = 3): Promise<NewsPublic[]> {
  const c = await col();
  const rows = await c.query({
    where: [
      ["status", "==", "published"],
      ["pinned", "==", true],
      ["audience", "in", audiencesFor(role)],
    ],
    orderBy: ORDER,
    limit,
  });
  return Promise.all(rows.map(toNewsPublic));
}

export async function getNewsBySlug(slug: string): Promise<News | null> {
  const rows = await (await col()).query({ where: [["slug", "==", slug]], limit: 1 });
  return rows[0] ?? null;
}
export async function getNews(id: string): Promise<News | null> {
  return (await col()).get(id);
}
export async function saveNews(n: News) {
  await (await col()).set(n.id, n);
}
export async function updateNews(id: string, data: Partial<News>) {
  const db = await getDb();
  await (await col()).update(id, { ...data, updatedAt: db.now() });
}
export async function deleteNews(id: string) {
  await (await col()).delete(id);
}
