import { projectsListQuery } from "@/features/projects/params";
import { listProjects } from "@/features/projects/projects.repo";
import { createListHandler } from "@/lib/api/list-handler";

export const GET = createListHandler(projectsListQuery, (p) =>
  listProjects({
    type: p.type ?? null,
    year: p.year ?? null,
    researchAreaId: p.area ?? null,
    limit: p.limit,
    cursor: p.cursor ?? null,
  }),
);
