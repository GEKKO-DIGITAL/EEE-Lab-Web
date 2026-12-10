import "server-only";

import { can } from "@eee/rbac";
import type { SessionUser } from "@eee/schemas";

import type { PortalBadges } from "@/components/layout/portal-sidebar";
import { countPendingUsers } from "@/features/auth/users.repo";
import { countPendingGraduationRequests } from "@/features/graduation/graduation.repo";
import { countUnread as countUnreadMessages } from "@/features/inbox/messages.repo";
import { countPapersInReview } from "@/features/papers/papers.repo";
import { countReviewQueue } from "@/features/projects/projects.repo";
import { countPendingSupervisorRequests } from "@/features/supervisor-requests/supervisor-requests.repo";

import { CACHE_TAGS, CACHE_TTL, cachedRead } from "@/lib/cache";

const countPendingUsersCached = cachedRead(["badges-pending-users"], () => countPendingUsers(), {
  tags: [CACHE_TAGS.badges],
  revalidate: CACHE_TTL.badges,
});
const countPendingGraduationsCached = cachedRead(
  ["badges-pending-graduations"],
  () => countPendingGraduationRequests(),
  { tags: [CACHE_TAGS.badges], revalidate: CACHE_TTL.badges },
);
const countPendingSupervisorRequestsCached = cachedRead(
  ["badges-pending-supervisor-requests"],
  () => countPendingSupervisorRequests(),
  { tags: [CACHE_TAGS.badges], revalidate: CACHE_TTL.badges },
);
const countPapersInReviewCached = cachedRead(
  ["badges-pending-paper-reviews"],
  () => countPapersInReview(),
  { tags: [CACHE_TAGS.badges, CACHE_TAGS.papers], revalidate: CACHE_TTL.badges },
);
const countUnreadMessagesCached = cachedRead(
  ["badges-unread-messages"],
  () => countUnreadMessages(),
  { tags: [CACHE_TAGS.badges], revalidate: CACHE_TTL.badges },
);

/** Small counts shown next to sidebar items. Each is a cheap aggregate query, cached across admin clicks. */
export async function getPortalBadges(viewer: SessionUser): Promise<PortalBadges> {
  const [
    pendingRegistrations,
    pendingGraduations,
    pendingSupervisorRequests,
    pendingPaperReviews,
    unreadMessages,
    reviewQueue,
  ] = await Promise.all([
    can(viewer.role, "registrations:review")
      ? countPendingUsersCached().catch(() => 0)
      : Promise.resolve(0),
    can(viewer.role, "registrations:review")
      ? countPendingGraduationsCached().catch(() => 0)
      : Promise.resolve(0),
    can(viewer.role, "people:edit")
      ? countPendingSupervisorRequestsCached().catch(() => 0)
      : Promise.resolve(0),
    can(viewer.role, "papers:edit-any")
      ? countPapersInReviewCached().catch(() => 0)
      : Promise.resolve(0),
    can(viewer.role, "inbox:view")
      ? countUnreadMessagesCached().catch(() => 0)
      : Promise.resolve(0),
    can(viewer.role, "projects:review")
      ? countReviewQueue(viewer.personId).catch(() => 0)
      : Promise.resolve(0),
  ]);
  const out: PortalBadges = {};
  if (pendingRegistrations) out.pendingRegistrations = pendingRegistrations;
  if (pendingGraduations) out.pendingGraduations = pendingGraduations;
  if (pendingSupervisorRequests) out.pendingSupervisorRequests = pendingSupervisorRequests;
  if (pendingPaperReviews) out.pendingPaperReviews = pendingPaperReviews;
  if (unreadMessages) out.unreadMessages = unreadMessages;
  if (reviewQueue) out.reviewQueue = reviewQueue;
  return out;
}
