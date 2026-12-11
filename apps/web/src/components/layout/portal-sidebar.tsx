"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ExternalLink } from "lucide-react";

import type { Role } from "@eee/rbac";

import { Icon } from "@/components/icons";
import { Logo } from "@/components/eee/logo";
import { visibleNav, type PortalNavItem } from "@/config/nav";
import { cn } from "@/lib/utils";

export { visibleNav };
export type PortalBadges = Partial<Record<NonNullable<PortalNavItem["badgeKey"]>, number>>;

export function PortalSidebar({
  role,
  badges = {},
  onNavigate,
  className,
}: {
  role: Role;
  badges?: PortalBadges;
  onNavigate?: () => void;
  className?: string;
}) {
  const pathname = usePathname();
  const groups = visibleNav(role);

  return (
    <nav
      aria-label="Portal"
      className={cn(
        "flex h-full flex-col gap-6 overflow-y-auto overflow-x-hidden px-3 py-4",
        className,
      )}
    >
      {/* The sidebar is narrower than the site header: tighter spacing and a smaller crest keep
          the logo and crest inside it (no clipped crest, no horizontal scrollbar). */}
      <div className="px-1">
        <Logo withCrest className="gap-2 sm:gap-2" crestClassName="pl-2" crestSize={30} />
      </div>
      {groups.map((g) => (
        <div key={g.heading} className="flex flex-col gap-1">
          <p className="num text-muted-foreground px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.18em]">
            {g.heading}
          </p>
          {g.items.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : pathname === item.href || pathname.startsWith(item.href + "/");
            const badge = item.badgeKey ? badges[item.badgeKey] : undefined;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group relative flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition-colors",
                  active
                    ? "bg-primary/10 text-primary font-medium"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                {active ? (
                  <span
                    aria-hidden="true"
                    className="bg-primary absolute inset-y-1.5 -left-3 w-0.5 rounded-r"
                  />
                ) : null}
                <Icon name={item.icon} className="size-4 shrink-0" />
                <span className="truncate">{item.label}</span>
                {badge ? (
                  <span
                    className="num bg-copper/15 text-copper ml-auto rounded-full px-1.5 py-px text-[10px] font-semibold"
                    aria-label={
                      item.badgeKey === "pendingSupervisorRequests"
                        ? `${badge} pending supervisor ${badge === 1 ? "request" : "requests"}`
                        : item.badgeKey === "pendingPaperReviews"
                          ? `${badge} paper${badge === 1 ? "" : "s"} awaiting review`
                          : undefined
                    }
                  >
                    {badge > 99 ? "99+" : badge}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </div>
      ))}
      <div className="mt-auto px-2 pt-4">
        <Link
          href="/"
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-xs"
        >
          <ExternalLink className="size-3.5" /> Public site
        </Link>
      </div>
    </nav>
  );
}
