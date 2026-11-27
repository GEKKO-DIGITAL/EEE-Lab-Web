import { listNews } from "@/features/news/news.repo";
import { newsListQuery } from "@/features/news/params";
import { createListHandler } from "@/lib/api/list-handler";

export const GET = createListHandler(newsListQuery, (p, viewer) =>
  listNews({
    role: viewer?.role ?? null,
    kind: p.kind ?? null,
    audience: p.audience ?? null,
    limit: p.limit,
    cursor: p.cursor ?? null,
  }),
);
