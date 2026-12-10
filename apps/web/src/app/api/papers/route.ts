import { listPapers } from "@/features/papers/papers.repo";
import { papersListQuery } from "@/features/papers/params";
import { createListHandler } from "@/lib/api/list-handler";

export const GET = createListHandler(papersListQuery, (p) =>
  listPapers({
    year: p.year ?? null,
    type: p.type ?? null,
    researchAreaId: p.area ?? null,
    authorId: p.author ?? null,
    q: p.q ?? null,
    limit: p.limit,
    cursor: p.cursor ?? null,
    mrslOnly: true,
  }),
);
