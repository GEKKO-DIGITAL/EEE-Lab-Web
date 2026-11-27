import { z } from "zod";

import { ROLES } from "@eee/rbac";
import { pageParams } from "@eee/schemas";

import { listAccounts, toAccountRow } from "@/features/auth/users.repo";
import { createAdminListHandler } from "@/lib/api/admin-list-handler";

const query = pageParams.extend({
  role: z.enum(ROLES).optional().nullable(),
  status: z.enum(["pending", "active", "suspended", "rejected"]).optional().nullable(),
  email: z.string().trim().email().optional().nullable().or(z.literal("")),
});

export const GET = createAdminListHandler("accounts:view", query, async (p, viewer) => {
  const page = await listAccounts({
    limit: p.limit,
    cursor: p.cursor ?? null,
    role: p.role ?? null,
    status: p.status ?? null,
    email: p.email || null,
  });
  return { ...page, items: page.items.map((u) => toAccountRow(u, viewer.uid)) };
});
