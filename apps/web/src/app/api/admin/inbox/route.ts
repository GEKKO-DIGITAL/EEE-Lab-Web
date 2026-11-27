import { z } from "zod";

import { pageParams, type Message } from "@eee/schemas";

import { listMessages } from "@/features/inbox/messages.repo";
import { createAdminListHandler } from "@/lib/api/admin-list-handler";

const query = pageParams.extend({
  filter: z.enum(["inbox", "unread", "archived"]).default("inbox"),
});

export type InboxRow = Omit<Message, "ip" | "tenantId">;

export const GET = createAdminListHandler("inbox:view", query, async (p) => {
  const page = await listMessages({ filter: p.filter, limit: p.limit, cursor: p.cursor ?? null });
  const items: InboxRow[] = page.items.map(({ ip: _ip, tenantId: _t, ...rest }) => rest);
  return { ...page, items };
});
