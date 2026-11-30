import { listGraduationRequestsPage } from "@/features/graduation/graduation.repo";
import { graduationListParams } from "@/features/graduation/params";
import { createAdminListHandler } from "@/lib/api/admin-list-handler";

export const GET = createAdminListHandler("registrations:review", graduationListParams, (p) =>
  listGraduationRequestsPage({ status: p.status, limit: p.limit, cursor: p.cursor ?? null }),
);
