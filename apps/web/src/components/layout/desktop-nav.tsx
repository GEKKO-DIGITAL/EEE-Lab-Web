"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown } from "lucide-react";

import { Icon } from "@/components/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { NavItem } from "@/config/nav";
import { cn } from "@/lib/utils";

function isActive(pathname: string, item: NavItem) {
  if (item.href !== "#" && (pathname === item.href || pathname.startsWith(item.href + "/")))
    return true;
  return (
    item.children?.some((c) => pathname === c.href || pathname.startsWith(c.href + "/")) ?? false
  );
}

export function DesktopNav({ items, className }: { items: NavItem[]; className?: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Primary" className={cn("items-center gap-0.5", className)}>
      {items.map((item) => {
        const active = isActive(pathname, item);
        const base = cn(
          "relative inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-1.5 text-[13px] font-medium transition-colors xl:px-3 xl:text-sm",
          active
            ? "text-foreground"
            : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
        );
        if (!item.children) {
          return (
            <Link
              key={item.label}
              href={item.href}
              className={base}
              aria-current={active ? "page" : undefined}
            >
              {item.label}
              {active ? <ActiveDot /> : null}
            </Link>
          );
        }
        return (
          <DropdownMenu key={item.label} modal={false}>
            <DropdownMenuTrigger
              className={cn(
                base,
                "data-[state=open]:bg-accent/60 data-[state=open]:text-foreground",
              )}
            >
              {item.label}
              <ChevronDown className="size-3.5 opacity-70 transition-transform duration-200 group-data-[state=open]:rotate-180" />
              {active ? <ActiveDot /> : null}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" sideOffset={8} className="w-72 p-1.5">
              {item.children.map((c) => (
                <DropdownMenuItem
                  key={c.href}
                  asChild
                  className="items-start gap-3 rounded-md p-2.5"
                >
                  <Link href={c.href}>
                    <span className="bg-accent text-accent-foreground mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md">
                      <Icon name={c.icon} className="size-4" />
                    </span>
                    <span className="flex flex-col gap-0.5">
                      <span className="text-foreground text-sm font-medium">{c.label}</span>
                      {c.description ? (
                        <span className="text-muted-foreground text-xs">{c.description}</span>
                      ) : null}
                    </span>
                  </Link>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        );
      })}
    </nav>
  );
}

function ActiveDot() {
  return (
    <span
      className="bg-primary absolute -bottom-0.5 left-1/2 size-1 -translate-x-1/2 rounded-full"
      aria-hidden="true"
    />
  );
}
