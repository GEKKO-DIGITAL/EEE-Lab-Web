import { z } from "zod";

import { pageParams, personType, type Person } from "@eee/schemas";

import { listPeopleAdmin } from "@/features/people/people.repo";
import {
  getSupervisorRequest,
  listPendingSupervisorRequestPersonIds,
} from "@/features/supervisor-requests/supervisor-requests.repo";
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
  | "labRole"
  | "visibility"
  | "paperCount"
  | "projectCount"
  | "rank"
  | "updatedAt"
  | "supervisorPersonId"
> & {
  linked: boolean;
  pendingSupervisorRequest: boolean;
  preferredSupervisorId: string | null;
  preferredSupervisorName: string | null;
};

export const GET = createAdminListHandler("people:edit", query, async (p) => {
  const [page, pendingIds] = await Promise.all([
    listPeopleAdmin({
      type: p.type ?? null,
      q: p.q ?? null,
      limit: p.limit,
      cursor: p.cursor ?? null,
    }),
    listPendingSupervisorRequestPersonIds(),
  ]);

  const pendingOnPage = page.items.filter((x) => pendingIds.has(x.id));
  const pendingDetails = await Promise.all(
    pendingOnPage.map(async (x) => [x.id, await getSupervisorRequest(x.id)] as const),
  );
  const pendingById = new Map(pendingDetails);

  const items: PersonAdminRow[] = page.items.map((x) => {
    const req = pendingById.get(x.id);
    return {
      id: x.id,
      slug: x.slug,
      type: x.type,
      fullName: x.fullName,
      studentId: x.studentId,
      batch: x.batch,
      designation: x.designation,
      labRole: x.labRole ?? null,
      visibility: x.visibility,
      paperCount: x.paperCount,
      projectCount: x.projectCount,
      rank: x.rank,
      updatedAt: x.updatedAt,
      supervisorPersonId: x.supervisorPersonId ?? null,
      linked: !!x.userUid,
      pendingSupervisorRequest: pendingIds.has(x.id),
      preferredSupervisorId: req?.preferredSupervisorId ?? null,
      preferredSupervisorName: req?.preferredSupervisorName ?? null,
    };
  });
  return { ...page, items };
});
