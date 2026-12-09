import "server-only";

import { can } from "@eee/rbac";
import type { SessionUser } from "@eee/schemas";

import type { PortalBadges } from "@/components/layout/portal-sidebar";
import { countPendingUsers } from "@/features/auth/users.repo";
import { countPendingGraduationRequests } from "@/features/graduation/graduation.repo";
import { countUnread as countUnreadMessages } from "@/features/inbox/messages.repo";
import { countReviewQueue } from "@/features/projects/projects.repo";
import { countPendingSupervisorRequests } from "@/features/supervisor-requests/supervisor-requests.repo";

/** Small counts shown next to sidebar items. Each is a cheap aggregate query. */
export async function getPortalBadges(viewer: SessionUser): Promise<PortalBadges> {
  const [
    pendingRegistrations,
    pendingGraduations,
    pendingSupervisorRequests,
    unreadMessages,
    reviewQueue,
  ] = await Promise.all([
    can(viewer.role, "registrations:review")
      ? countPendingUsers().catch(() => 0)
      : Promise.resolve(0),
    can(viewer.role, "registrations:review")
      ? countPendingGraduationRequests().catch(() => 0)
      : Promise.resolve(0),
    can(viewer.role, "people:edit")
      ? countPendingSupervisorRequests().catch(() => 0)
      : Promise.resolve(0),
    can(viewer.role, "inbox:view") ? countUnreadMessages().catch(() => 0) : Promise.resolve(0),
    can(viewer.role, "projects:review")
      ? countReviewQueue(viewer.personId).catch(() => 0)
      : Promise.resolve(0),
  ]);
  const out: PortalBadges = {};
  if (pendingRegistrations) out.pendingRegistrations = pendingRegistrations;
  if (pendingGraduations) out.pendingGraduations = pendingGraduations;
  if (pendingSupervisorRequests) out.pendingSupervisorRequests = pendingSupervisorRequests;
  if (unreadMessages) out.unreadMessages = unreadMessages;
  if (reviewQueue) out.reviewQueue = reviewQueue;
  return out;
}
