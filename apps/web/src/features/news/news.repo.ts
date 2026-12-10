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

import { CACHE_TAGS, CACHE_TTL, cachedRead, entityTag } from "@/lib/cache";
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

/** Collapse role into its distinct audience visibility bucket so all users in a tier share cache. */
function audienceBucket(role: Role | null): "public" | "student" | "alumni" | "staff" {
  if (!role || role === "pending") return "public";
  if (role === "student") return "student";
  if (role === "alumni") return "alumni";
  return "staff";
}

function audiencesForBucket(bucket: "public" | "student" | "alumni" | "staff"): NewsAudience[] {
  if (bucket === "public") return ["public"];
  if (bucket === "student") return ["public", "members", "students"];
  if (bucket === "alumni") return ["public", "members", "alumni"];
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

const listPublishedNewsCached = cachedRead(
  ["news-list-published"],
  async (
    bucket: "public" | "student" | "alumni" | "staff",
    kind: string,
    audience: string,
    limit: number,
    cursor: string,
  ): Promise<Page<NewsPublic>> => {
    const c = await col();
    const where: Where[] = [["status", "==", "published"]];
    const allowed = audiencesForBucket(bucket);
    if (audience && allowed.includes(audience as NewsAudience)) {
      where.push(["audience", "==", audience]);
    } else {
      where.push(["audience", "in", allowed]);
    }
    if (kind) where.push(["kind", "==", kind]);
    const rows = await c.query(pageSpec({ where, orderBy: ORDER }, limit, cursor || null));
    const page = toPage(rows, limit, ORDER);
    return { ...page, items: await Promise.all(page.items.map(toNewsPublic)) };
  },
  { tags: [CACHE_TAGS.news, CACHE_TAGS.newsList], revalidate: CACHE_TTL.feed },
);

export async function listNews(params: NewsListParams): Promise<Page<NewsPublic>> {
  const status = params.status ?? "published";
  if (status === "published") {
    return listPublishedNewsCached(
      audienceBucket(params.role),
      params.kind ?? "",
      params.audience ?? "",
      params.limit,
      params.cursor ?? "",
    );
  }
  const c = await col();
  const where: Where[] = [];
  if (status !== "all") where.push(["status", "==", status]);
  const allowed = audiencesFor(params.role);
  if (params.audience && allowed.includes(params.audience))
    where.push(["audience", "==", params.audience]);
  else where.push(["audience", "in", allowed]);
  if (params.kind) where.push(["kind", "==", params.kind]);
  const order: OrderBy[] = [["updatedAt", "desc"]];
  const rows = await c.query(pageSpec({ where, orderBy: order }, params.limit, params.cursor));
  const page = toPage(rows, params.limit, order);
  return { ...page, items: await Promise.all(page.items.map(toNewsPublic)) };
}

const listPinnedNewsCached = cachedRead(
  ["news-pinned"],
  async (
    bucket: "public" | "student" | "alumni" | "staff",
    limit: number,
  ): Promise<NewsPublic[]> => {
    const c = await col();
    const rows = await c.query({
      where: [
        ["status", "==", "published"],
        ["pinned", "==", true],
        ["audience", "in", audiencesForBucket(bucket)],
      ],
      orderBy: ORDER,
      limit,
    });
    return Promise.all(rows.map(toNewsPublic));
  },
  { tags: [CACHE_TAGS.news, CACHE_TAGS.newsPinned], revalidate: CACHE_TTL.feed },
);

export async function listPinnedNews(role: Role | null, limit = 3): Promise<NewsPublic[]> {
  return listPinnedNewsCached(audienceBucket(role), limit);
}

const getNewsBySlugCached = cachedRead(
  ["news-by-slug"],
  async (slug: string): Promise<News | null> => {
    const rows = await (await col()).query({ where: [["slug", "==", slug]], limit: 1 });
    return rows[0] ?? null;
  },
  { tags: (slug) => [CACHE_TAGS.news, entityTag.news(slug)], revalidate: CACHE_TTL.feed },
);

export async function getNewsBySlug(slug: string): Promise<News | null> {
  return getNewsBySlugCached(slug);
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
