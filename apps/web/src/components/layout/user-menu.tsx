"use client";

import { useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { LayoutDashboard, LogOut, UserRound } from "lucide-react";
import { toast } from "sonner";

import { homeFor, ROLE_LABEL } from "@eee/rbac";
import type { ViewerChip } from "@eee/schemas";

import { PersonPhoto } from "@/components/shared/person-photo";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOutEverywhere } from "@/features/auth/client";
import { AuthStatusOverlay } from "@/features/auth/components/auth-status-overlay";

export function UserMenu({ viewer }: { viewer: ViewerChip }) {
  const qc = useQueryClient();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  async function confirmSignOut() {
    if (signingOut) return;
    setConfirmOpen(false);
    setSigningOut(true);
    try {
      await signOutEverywhere();
      qc.clear();
      window.location.assign("/");
    } catch {
      setSigningOut(false);
      toast.error("Could not sign out", {
        description: "Check your connection and try again.",
      });
    }
  }

  return (
    <>
      <AuthStatusOverlay
        open={signingOut}
        title="Signing you out…"
        description="Closing your session and returning to the home page."
      />
      <DropdownMenu>
        <DropdownMenuTrigger
          className="ring-offset-background focus-visible:ring-ring ml-1 cursor-pointer rounded-full outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
          aria-label="Account menu"
          disabled={signingOut}
        >
          <PersonPhoto
            person={{
              photoPath: viewer.photoURL,
              fullName: viewer.displayName,
              type: viewer.role,
            }}
            kind={viewer.role}
            size="sm"
            sizes="32px"
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel className="flex flex-col gap-0.5">
            <span className="truncate text-sm font-medium">{viewer.displayName}</span>
            <span className="text-muted-foreground truncate text-xs font-normal">
              {viewer.email}
            </span>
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
          <DropdownMenuItem disabled={signingOut} onSelect={() => setConfirmOpen(true)}>
            <LogOut /> Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog
        open={confirmOpen}
        onOpenChange={(next) => {
          if (!signingOut) setConfirmOpen(next);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Sign out?</DialogTitle>
            <DialogDescription>
              You&apos;ll be signed out of your account on this browser and returned to the home
              page.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setConfirmOpen(false)}
              disabled={signingOut}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void confirmSignOut()}
              disabled={signingOut}
            >
              <LogOut className="size-4" />
              Sign out
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
