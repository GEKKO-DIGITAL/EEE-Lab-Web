import { z } from "zod";

import { pageParams, personType, type Person } from "@eee/schemas";

import { getPeopleByIds, listPeopleAdmin } from "@/features/people/people.repo";
import {
  getSupervisorRequest,
  listPendingSupervisorRequestPersonIds,
} from "@/features/supervisor-requests/supervisor-requests.repo";
import { createAdminListHandler } from "@/lib/api/admin-list-handler";

const adminPeopleTypeFilter = z.enum([...personType.options, "mentor"]);

const query = pageParams.extend({
  type: adminPeopleTypeFilter.optional().nullable(),
  q: z.string().trim().max(120).optional().nullable(),
  /** When true, only students with an open supervisor request. */
  supervisorPending: z.coerce.boolean().optional().nullable(),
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
  | "featured"
  | "mentor"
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

function toAdminRow(
  x: Person,
  pendingIds: Set<string>,
  req: Awaited<ReturnType<typeof getSupervisorRequest>> | undefined,
): PersonAdminRow {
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
    featured: Boolean(x.featured),
    mentor: x.type === "alumni" && Boolean(x.mentor),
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
}

export const GET = createAdminListHandler("people:edit", query, async (p) => {
  const pendingIds = await listPendingSupervisorRequestPersonIds();

  if (p.supervisorPending) {
    const ids = [...pendingIds];
    let people = await getPeopleByIds(ids);
    if (p.type === "mentor")
      people = people.filter((x) => x.type === "alumni" && Boolean(x.mentor));
    else if (p.type === "alumni") people = people.filter((x) => x.type === "alumni" && !x.mentor);
    else if (p.type) people = people.filter((x) => x.type === p.type);
    if (p.q?.trim()) {
      const needle = p.q.trim().toLowerCase();
      people = people.filter(
        (x) =>
          x.fullName.toLowerCase().includes(needle) ||
          (x.studentId?.toLowerCase().includes(needle) ?? false),
      );
    }
    people.sort((a, b) => a.sortName.localeCompare(b.sortName) || a.id.localeCompare(b.id));

    const limit = p.limit;
    const start = p.cursor ? Math.max(0, people.findIndex((x) => x.id === p.cursor) + 1) : 0;
    const slice = people.slice(start, start + limit);
    const pendingDetails = await Promise.all(
      slice.map(async (x) => [x.id, await getSupervisorRequest(x.id)] as const),
    );
    const pendingById = new Map(pendingDetails);
    const items = slice.map((x) => toAdminRow(x, pendingIds, pendingById.get(x.id)));
    const last = slice[slice.length - 1];
    return {
      items,
      nextCursor: slice.length === limit && last ? last.id : null,
      hasMore: start + slice.length < people.length,
    };
  }

  const page = await listPeopleAdmin({
    type: p.type ?? null,
    q: p.q ?? null,
    limit: p.limit,
    cursor: p.cursor ?? null,
  });

  const pendingOnPage = page.items.filter((x) => pendingIds.has(x.id));
  const pendingDetails = await Promise.all(
    pendingOnPage.map(async (x) => [x.id, await getSupervisorRequest(x.id)] as const),
  );
  const pendingById = new Map(pendingDetails);

  const items: PersonAdminRow[] = page.items.map((x) =>
    toAdminRow(x, pendingIds, pendingById.get(x.id)),
  );
  return { ...page, items };
});
