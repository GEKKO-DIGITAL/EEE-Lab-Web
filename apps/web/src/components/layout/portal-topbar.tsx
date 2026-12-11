"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Menu } from "lucide-react";

import { ROLE_LABEL } from "@eee/rbac";
import { isNotificationRole, type ViewerChip } from "@eee/schemas";

import { ThemeToggle } from "@/components/layout/theme-toggle";
import { UserMenu } from "@/components/layout/user-menu";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { VIEWER_CHIP_QUERY_KEY, writeCachedViewer } from "@/features/auth/viewer-cache";
import { NotificationBell } from "@/features/notifications/components/notification-bell";

import { PortalSidebar, type PortalBadges } from "./portal-sidebar";

export function PortalTopbar({ viewer, badges }: { viewer: ViewerChip; badges: PortalBadges }) {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  // Share the portal's (server-resolved) chip with the public header, so going back to the
  // site shows the same avatar immediately instead of a signed-out flash.
  const { displayName, email, role, photoURL } = viewer;
  useEffect(() => {
    const chip: ViewerChip = { displayName, email, role, photoURL };
    qc.setQueryData(VIEWER_CHIP_QUERY_KEY, chip);
    writeCachedViewer(chip);
  }, [qc, displayName, email, role, photoURL]);
  return (
    <header className="glass border-border/60 bg-background/65 sticky top-0 z-30 flex h-14 items-center gap-2 border-b px-4 backdrop-blur-lg lg:px-6">
      {viewer.role !== "pending" ? (
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation">
              <Menu className="size-5" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-72 p-0">
            <SheetTitle className="sr-only">Portal navigation</SheetTitle>
            <PortalSidebar role={viewer.role} badges={badges} onNavigate={() => setOpen(false)} />
          </SheetContent>
        </Sheet>
      ) : null}
      <span className="num bg-accent text-accent-foreground hidden rounded px-1.5 py-0.5 text-[10px] uppercase tracking-wider sm:inline">
        {ROLE_LABEL[viewer.role]}
      </span>
      <div className="ml-auto flex items-center gap-1.5">
        {isNotificationRole(viewer.role) ? <NotificationBell /> : null}
        <ThemeToggle />
        <UserMenu viewer={viewer} />
      </div>
    </header>
  );
}
