import { z } from "zod";

import { pageParams, type AuditLog } from "@eee/schemas";

import { listAudit } from "@/features/audit/audit.repo";
import { createAdminListHandler } from "@/lib/api/admin-list-handler";

const query = pageParams.extend({
  action: z.string().trim().max(80).optional().nullable(),
  area: z
    .string()
    .trim()
    .regex(/^[a-z-]{0,40}$/)
    .optional()
    .nullable(),
  actorUid: z.string().trim().max(128).optional().nullable(),
});

/** Browser projection: no IPs / user agents / raw ids beyond what's displayed. */
export type AuditRow = Pick<
  AuditLog,
  "id" | "actorName" | "actorRole" | "action" | "targetType" | "targetLabel" | "diff" | "at"
>;

export const GET = createAdminListHandler("audit:view", query, async (p) => {
  const page = await listAudit({
    limit: p.limit,
    cursor: p.cursor ?? null,
    action: p.action || undefined,
    actionPrefix: p.area ? `${p.area}.` : undefined,
    actorUid: p.actorUid || undefined,
  });
  const items: AuditRow[] = page.items.map((a) => ({
    id: a.id,
    actorName: a.actorName,
    actorRole: a.actorRole,
    action: a.action,
    targetType: a.targetType,
    targetLabel: a.targetLabel,
    diff: a.diff,
    at: a.at,
  }));
  return { ...page, items };
});
