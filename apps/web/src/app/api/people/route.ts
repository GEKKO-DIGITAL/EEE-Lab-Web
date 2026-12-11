import { isMember } from "@eee/rbac";

import { listPeople, toPersonListItem } from "@/features/people/people.repo";
import { peopleListQuery } from "@/features/people/params";
import { createListHandler } from "@/lib/api/list-handler";

export const GET = createListHandler(peopleListQuery, async (p, viewer) => {
  const page = await listPeople({
    type: p.type,
    mentorOnly: Boolean(p.mentor),
    batch: p.batch ?? null,
    gender: p.gender ?? null,
    supervisor: p.supervisor ?? null,
    country: p.country ?? null,
    researchAreaId: p.area ?? null,
    q: p.q ?? null,
    limit: p.limit,
    cursor: p.cursor ?? null,
    includeMembersOnly: isMember(viewer?.role),
  });
  return { ...page, items: page.items.map(toPersonListItem) };
});
