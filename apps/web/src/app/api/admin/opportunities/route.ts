import { opportunityStatus, pageParams, type OpportunityPublic } from "@eee/schemas";

import { listOpportunities } from "@/features/opportunities/opportunities.repo";
import { createAdminListHandler } from "@/lib/api/admin-list-handler";

const query = pageParams.extend({ status: opportunityStatus.optional().nullable() });

export type OpportunityAdminRow = Pick<
  OpportunityPublic,
  | "id"
  | "title"
  | "organization"
  | "kind"
  | "status"
  | "deadline"
  | "postedBy"
  | "applicantCount"
  | "createdAt"
>;

export const GET = createAdminListHandler("opportunities:moderate", query, async (p) => {
  const page = await listOpportunities({
    status: p.status ?? "all",
    limit: p.limit,
    cursor: p.cursor ?? null,
  });
  const items: OpportunityAdminRow[] = page.items.map((o) => ({
    id: o.id,
    title: o.title,
    organization: o.organization,
    kind: o.kind,
    status: o.status,
    deadline: o.deadline,
    postedBy: o.postedBy,
    applicantCount: o.applicantCount,
    createdAt: o.createdAt,
  }));
  return { ...page, items };
});
