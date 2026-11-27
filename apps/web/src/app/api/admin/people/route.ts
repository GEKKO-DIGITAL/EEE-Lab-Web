import { z } from "zod";

import { pageParams, personType, type Person } from "@eee/schemas";

import { listPeopleAdmin } from "@/features/people/people.repo";
import { createAdminListHandler } from "@/lib/api/admin-list-handler";

const query = pageParams.extend({
  type: personType.optional().nullable(),
  q: z.string().trim().max(120).optional().nullable(),
});

/** Admin projection: internal fields and search tokens stay on the server. */
export type PersonAdminRow = Pick<
  Person,
  | "id"
  | "slug"
  | "type"
  | "fullName"
  | "studentId"
  | "batch"
  | "designation"
  | "visibility"
  | "paperCount"
  | "projectCount"
  | "rank"
  | "updatedAt"
> & { linked: boolean };

export const GET = createAdminListHandler("people:edit", query, async (p) => {
  const page = await listPeopleAdmin({
    type: p.type ?? null,
    q: p.q ?? null,
    limit: p.limit,
    cursor: p.cursor ?? null,
  });
  const items: PersonAdminRow[] = page.items.map((x) => ({
    id: x.id,
    slug: x.slug,
    type: x.type,
    fullName: x.fullName,
    studentId: x.studentId,
    batch: x.batch,
    designation: x.designation,
    visibility: x.visibility,
    paperCount: x.paperCount,
    projectCount: x.projectCount,
    rank: x.rank,
    updatedAt: x.updatedAt,
    linked: !!x.userUid,
  }));
  return { ...page, items };
});
