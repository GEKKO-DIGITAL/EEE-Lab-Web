import { can } from "@eee/rbac";
import { opportunityKind, pageParams } from "@eee/schemas";

import { listOpportunities } from "@/features/opportunities/opportunities.repo";
import { createListHandler } from "@/lib/api/list-handler";
import { AppError } from "@/lib/errors/app-error";

const query = pageParams.extend({ kind: opportunityKind.optional() });

export const GET = createListHandler(
  query,
  async (p, viewer) => {
    if (!viewer) throw new AppError("unauthenticated");
    if (!can(viewer.role, "opportunities:apply")) throw new AppError("forbidden");
    return listOpportunities({ kind: p.kind ?? null, limit: p.limit, cursor: p.cursor ?? null });
  },
  { cache: "private" },
);
