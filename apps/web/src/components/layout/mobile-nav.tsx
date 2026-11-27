"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Menu } from "lucide-react";

import { homeFor } from "@eee/rbac";
import type { ViewerChip } from "@eee/schemas";

import { Icon } from "@/components/icons";
import { Logo } from "@/components/eee/logo";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { NavItem } from "@/config/nav";
import { cn } from "@/lib/utils";

export function MobileNav({ items, viewer }: { items: NavItem[]; viewer: ViewerChip | null }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  const flat: NavItem[] = items.flatMap((i) => (i.children ? i.children : [i]));

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu">
          <Menu className="size-5" />
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="flex w-[88vw] max-w-sm flex-col gap-0 p-0">
        <SheetTitle className="sr-only">Menu</SheetTitle>
        <div className="flex h-16 items-center border-b px-5">
          <Logo />
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-3" aria-label="Mobile">
          <ul className="flex flex-col gap-0.5">
            {flat.map((item) => {
              const active = pathname === item.href || pathname.startsWith(item.href + "/");
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className={cn(
                      "flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-[15px] font-medium transition-colors",
                      active
                        ? "bg-accent text-accent-foreground"
                        : "text-foreground hover:bg-accent/60",
                    )}
                  >
                    <Icon name={item.icon ?? "cpu"} className="text-muted-foreground size-4" />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="border-t p-4">
          {viewer ? (
            <Button asChild className="press w-full">
              <Link href={homeFor(viewer.role)} onClick={() => setOpen(false)}>
                Open portal <ArrowRight className="size-4" />
              </Link>
            </Button>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" asChild>
                <Link href="/sign-in" onClick={() => setOpen(false)}>
                  Sign in
                </Link>
              </Button>
              <Button asChild className="press">
                <Link href="/sign-up" onClick={() => setOpen(false)}>
                  Join
                </Link>
              </Button>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
