import { pageParams, projectStatus, type ProjectPublic } from "@eee/schemas";

import { listProjects } from "@/features/projects/projects.repo";
import { createAdminListHandler } from "@/lib/api/admin-list-handler";

const query = pageParams.extend({ status: projectStatus.optional().nullable() });

export type ProjectAdminRow = Pick<
  ProjectPublic,
  | "id"
  | "slug"
  | "title"
  | "type"
  | "year"
  | "students"
  | "supervisor"
  | "status"
  | "featured"
  | "submittedAt"
  | "updatedAt"
>;

export const GET = createAdminListHandler("projects:delete", query, async (p) => {
  const page = await listProjects({
    status: p.status ?? "all",
    limit: p.limit,
    cursor: p.cursor ?? null,
  });
  const items: ProjectAdminRow[] = page.items.map((x) => ({
    id: x.id,
    slug: x.slug,
    title: x.title,
    type: x.type,
    year: x.year,
    students: x.students,
    supervisor: x.supervisor,
    status: x.status,
    featured: x.featured,
    submittedAt: x.submittedAt,
    updatedAt: x.updatedAt,
  }));
  return { ...page, items };
});
