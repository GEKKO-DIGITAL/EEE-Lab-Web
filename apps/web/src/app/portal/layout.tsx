import { redirect } from "next/navigation";

import { isNotificationRole, toViewerChip } from "@eee/schemas";

import { PortalSidebar } from "@/components/layout/portal-sidebar";
import { PortalTopbar } from "@/components/layout/portal-topbar";
import { NotificationsProvider } from "@/features/notifications/client/notifications-provider";
import {
  getInitialNotifications,
  getNotificationState,
} from "@/features/notifications/notifications.repo";
import { resolveUserBroadcastRooms } from "@/features/notifications/rooms";
import { getPersonById, toPublic } from "@/features/people/people.repo";
import { getPortalBadges } from "@/features/portal/badges";
import { getCurrentUser, toSessionUser } from "@/lib/auth/session";

async function viewerPhotoUrl(personId: string | null): Promise<string | null> {
  if (!personId) return null;
  const person = await getPersonById(personId);
  if (!person) return null;
  const pub = await toPublic(person);
  return pub.photoPath;
}

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.status === "suspended") {
    // Route through refresh so a stale/revoked session cookie (e.g. after Alumni transition)
    // is cleared cleanly before redirecting to /sign-in?reason=session.
    redirect("/api/auth/refresh?next=/portal");
  }
  const viewer = toSessionUser(currentUser);

  // Pending users get a minimal shell without the sidebar.
  if (viewer.role === "pending") {
    const directoryPhotoUrl = await viewerPhotoUrl(viewer.personId);
    return (
      <div className="flex min-h-dvh flex-col">
        <PortalTopbar viewer={toViewerChip(viewer, { photoUrl: directoryPhotoUrl })} badges={{}} />
        <main className="flex-1">{children}</main>
      </div>
    );
  }

  const [directoryPhotoUrl, badges] = await Promise.all([
    viewerPhotoUrl(viewer.personId),
    getPortalBadges(viewer),
  ]);
  const chip = toViewerChip(viewer, { photoUrl: directoryPhotoUrl });

  const shell = (
    <div className="flex min-h-dvh">
      <aside className="bg-sidebar sticky top-0 hidden h-dvh w-64 shrink-0 border-r lg:block">
        <PortalSidebar role={viewer.role} badges={badges} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <PortalTopbar viewer={chip} badges={badges} />
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8 2xl:px-14">
          <div className="mx-auto w-full max-w-[1680px]">{children}</div>
        </main>
      </div>
    </div>
  );

  // Strictly Student, Alumni, and Teacher hydrate notifications and connect to Socket.IO.
  if (isNotificationRole(currentUser.role) && currentUser.status === "active") {
    try {
      const state = await getNotificationState(currentUser);
      const rooms = await resolveUserBroadcastRooms(
        { ...currentUser, role: currentUser.role },
        state,
      );
      const initialNotifications = await getInitialNotifications(currentUser, rooms, state);
      return <NotificationsProvider initial={initialNotifications}>{shell}</NotificationsProvider>;
    } catch (err) {
      console.error("[portal] failed to hydrate notifications", err);
    }
  }

  return shell;
}
