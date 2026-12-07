import type { Metadata } from "next";

import { NotificationCenter } from "@/features/notifications/components/notification-center";
import { requireNotificationUser } from "@/lib/auth/guards";

export const metadata: Metadata = {
  title: "Notifications",
};

export default async function NotificationsPage() {
  // Strictly Student, Alumni, and Teacher — Admin/Staff roles receive 403 via middleware + guard.
  await requireNotificationUser();
  return <NotificationCenter />;
}
