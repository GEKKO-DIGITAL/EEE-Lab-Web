import { z } from "zod";

import { pageParams, publishStatus, type PaperPublic } from "@eee/schemas";

import { listPapers } from "@/features/papers/papers.repo";
import { createAdminListHandler } from "@/lib/api/admin-list-handler";

const query = pageParams.extend({
  status: publishStatus.optional().nullable(),
  q: z.string().trim().max(120).optional().nullable(),
});

export type PaperAdminRow = Pick<
  PaperPublic,
  "id" | "title" | "year" | "venue" | "type" | "authorNames" | "status" | "featured" | "updatedAt"
>;

export const GET = createAdminListHandler("papers:edit-any", query, async (p) => {
  const page = await listPapers({
    status: p.status ?? "all",
    q: p.q ?? null,
    limit: p.limit,
    cursor: p.cursor ?? null,
  });
  const items: PaperAdminRow[] = page.items.map((x) => ({
    id: x.id,
    title: x.title,
    year: x.year,
    venue: x.venue,
    type: x.type,
    authorNames: x.authorNames,
    status: x.status,
    featured: x.featured,
    updatedAt: x.updatedAt,
  }));
  return { ...page, items };
});
