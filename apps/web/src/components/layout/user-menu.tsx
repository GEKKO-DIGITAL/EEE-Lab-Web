"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LayoutDashboard, LogOut, UserRound } from "lucide-react";

import { homeFor, ROLE_LABEL } from "@eee/rbac";
import type { ViewerChip } from "@eee/schemas";

import { ProfileIcon } from "@/components/eee/profile-icon";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOutEverywhere } from "@/features/auth/client";

export function UserMenu({ viewer }: { viewer: ViewerChip }) {
  const router = useRouter();
  const [pending, start] = useTransition();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="ring-offset-background focus-visible:ring-ring ml-1 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
        aria-label="Account menu"
      >
        <ProfileIcon kind={viewer.role} size="sm" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="flex flex-col gap-0.5">
          <span className="truncate text-sm font-medium">{viewer.displayName}</span>
          <span className="text-muted-foreground truncate text-xs font-normal">{viewer.email}</span>
          <span className="num bg-accent text-accent-foreground mt-1 w-fit rounded px-1.5 py-0.5 text-[10px] uppercase tracking-wider">
            {ROLE_LABEL[viewer.role]}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={homeFor(viewer.role)}>
            <LayoutDashboard /> Portal
          </Link>
        </DropdownMenuItem>
        {viewer.role !== "pending" ? (
          <DropdownMenuItem asChild>
            <Link href="/portal/profile">
              <UserRound /> My profile
            </Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={pending}
          onClick={() =>
            start(async () => {
              await signOutEverywhere();
              router.push("/");
              router.refresh();
            })
          }
        >
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
