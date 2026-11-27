import { pageParams } from "@eee/schemas";

import { listRegistrations } from "@/features/registrations/service";
import { createAdminListHandler } from "@/lib/api/admin-list-handler";

export const GET = createAdminListHandler("registrations:review", pageParams, (p) =>
  listRegistrations({ limit: p.limit, cursor: p.cursor ?? null }),
);
