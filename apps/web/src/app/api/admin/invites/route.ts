import { pageParams, type Invite } from "@eee/schemas";

import { listInvites, type InviteStatus } from "@/features/invites/invites.repo";
import { createAdminListHandler } from "@/lib/api/admin-list-handler";

export type InviteRow = Pick<
  Invite,
  | "email"
  | "role"
  | "personId"
  | "invitedByName"
  | "note"
  | "expiresAt"
  | "usedAt"
  | "revokedAt"
  | "createdAt"
> & { id: string; status: InviteStatus };

export const GET = createAdminListHandler("invites:create", pageParams, async (p) => {
  const page = await listInvites({ limit: p.limit, cursor: p.cursor ?? null });
  // Never ship the token hint to the browser; the id is a hash and is only used to revoke.
  const items: InviteRow[] = page.items.map((i) => ({
    id: i.id,
    email: i.email,
    role: i.role,
    personId: i.personId,
    invitedByName: i.invitedByName,
    note: i.note,
    expiresAt: i.expiresAt,
    usedAt: i.usedAt,
    revokedAt: i.revokedAt,
    createdAt: i.createdAt,
    status: i.status,
  }));
  return { ...page, items };
});
