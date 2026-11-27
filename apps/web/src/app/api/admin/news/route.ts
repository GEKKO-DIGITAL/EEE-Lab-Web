import { newsKind, pageParams, publishStatus, type NewsPublic } from "@eee/schemas";

import { listNews } from "@/features/news/news.repo";
import { createAdminListHandler } from "@/lib/api/admin-list-handler";

const query = pageParams.extend({
  status: publishStatus.optional().nullable(),
  kind: newsKind.optional().nullable(),
});

export type NewsAdminRow = Pick<
  NewsPublic,
  | "id"
  | "slug"
  | "title"
  | "kind"
  | "audience"
  | "pinned"
  | "status"
  | "publishedAt"
  | "authorName"
  | "updatedAt"
>;

export const GET = createAdminListHandler("news:draft", query, async (p, viewer) => {
  const page = await listNews({
    role: viewer.role,
    status: p.status ?? "all",
    kind: p.kind ?? null,
    limit: p.limit,
    cursor: p.cursor ?? null,
  });
  const items: NewsAdminRow[] = page.items.map((n) => ({
    id: n.id,
    slug: n.slug,
    title: n.title,
    kind: n.kind,
    audience: n.audience,
    pinned: n.pinned,
    status: n.status,
    publishedAt: n.publishedAt,
    authorName: n.authorName,
    updatedAt: n.updatedAt,
  }));
  return { ...page, items };
});
