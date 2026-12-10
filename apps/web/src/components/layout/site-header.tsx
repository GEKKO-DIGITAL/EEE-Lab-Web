import Link from "next/link";
import { ArrowRight } from "lucide-react";

import type { ViewerChip } from "@eee/schemas";

import { Logo } from "@/components/eee/logo";
import { MobileNav } from "@/components/layout/mobile-nav";
import { DesktopNav } from "@/components/layout/desktop-nav";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { UserMenu } from "@/components/layout/user-menu";
import { Button } from "@/components/ui/button";
import { PUBLIC_NAV } from "@/config/nav";
import { CommandPalette } from "@/features/search/components/command-palette";

export function SiteHeader({ viewer }: { viewer: ViewerChip | null }) {
  return (
    <header className="glass border-border/60 bg-background/60 sticky top-0 z-40 border-b backdrop-blur-lg backdrop-saturate-150">
      <div className="mx-auto flex h-16 max-w-[1800px] items-center gap-3 px-4 sm:px-6 lg:px-10 2xl:px-16">
        <Logo withCrest />
        <DesktopNav items={PUBLIC_NAV} className="ml-6 hidden lg:flex" />
        <div className="ml-auto flex items-center gap-1.5">
          <CommandPalette />
          <ThemeToggle />
          {viewer ? (
            <UserMenu viewer={viewer} />
          ) : (
            <>
              <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex">
                <Link href="/sign-in">Sign in</Link>
              </Button>
              <Button size="sm" asChild className="press hidden sm:inline-flex">
                <Link href="/sign-up">
                  Join <ArrowRight className="size-4" />
                </Link>
              </Button>
            </>
          )}
          <MobileNav items={PUBLIC_NAV} viewer={viewer} />
        </div>
      </div>
    </header>
  );
}
