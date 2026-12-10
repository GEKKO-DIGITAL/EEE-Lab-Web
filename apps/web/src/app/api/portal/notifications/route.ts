import { NextResponse, type NextRequest } from "next/server";

import { notificationListQuerySchema } from "@eee/schemas";

import {
  getNotificationState,
  listNotificationsPage,
} from "@/features/notifications/notifications.repo";
import { resolveUserBroadcastRooms } from "@/features/notifications/rooms";
import { errorResponse } from "@/lib/api/error-response";
import { requireNotificationUser } from "@/lib/auth/guards";
import { enforceIpBlocklist } from "@/lib/security/ip-blocklist";

/**
 * Cursor-paginated notification history endpoint ("Load more" / category filter).
 * Strictly for Student, Alumni, and Teacher roles — never polled.
 */
export async function GET(req: NextRequest) {
  const blocked = await enforceIpBlocklist(req);
  if (blocked) return blocked;
  try {
    const user = await requireNotificationUser();
    const sp = req.nextUrl.searchParams;
    const query = notificationListQuerySchema.parse({
      limit: sp.get("limit") ?? undefined,
      cursor: sp.get("cursor") ?? undefined,
      category: sp.get("category") ?? undefined,
    });
    const state = await getNotificationState(user);
    const rooms = await resolveUserBroadcastRooms(user, state);
    const page = await listNotificationsPage(user, rooms, {
      limit: query.limit,
      cursor: query.cursor ?? null,
      category: query.category,
      state,
    });
    return NextResponse.json(
      { ok: true, data: page },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return errorResponse("notifications.list", error, { validationStatus: 422 });
  }
}
