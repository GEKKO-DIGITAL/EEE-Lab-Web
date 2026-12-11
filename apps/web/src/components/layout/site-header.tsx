import type { ViewerChip } from "@eee/schemas";

import { Logo } from "@/components/eee/logo";
import { DesktopNav } from "@/components/layout/desktop-nav";
import { HeaderAuthControls } from "@/components/layout/header-auth-controls";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { PUBLIC_NAV } from "@/config/nav";
import { SIGNED_IN_HINT_SCRIPT } from "@/features/auth/viewer-cache";
import { CommandPalette } from "@/features/search/components/command-palette";

export function SiteHeader({ viewer = null }: { viewer?: ViewerChip | null }) {
  return (
    <header className="glass border-border/60 bg-background/65 sticky top-0 z-40 border-b backdrop-blur-lg">
      {/* Runs before the header paints, so signed-in visitors never see "Sign in" flash. */}
      <script dangerouslySetInnerHTML={{ __html: SIGNED_IN_HINT_SCRIPT }} />
      <div className="mx-auto flex h-16 max-w-[1800px] items-center gap-2 px-4 sm:gap-3 sm:px-6 lg:px-10 2xl:px-16">
        {/* The logo never shrinks, so the nav can't slide over it. Between lg and xl the nav
            needs the room, so the IIUC crest steps aside there. */}
        <Logo withCrest className="shrink-0" crestClassName="lg:hidden xl:flex" />
        <DesktopNav items={PUBLIC_NAV} className="ml-1 hidden min-w-0 lg:flex xl:ml-6" />
        <div className="ml-auto flex shrink-0 items-center gap-1.5 lg:pl-2">
          <CommandPalette />
          <ThemeToggle />
          <HeaderAuthControls items={PUBLIC_NAV} initialViewer={viewer} />
        </div>
      </div>
    </header>
  );
}
