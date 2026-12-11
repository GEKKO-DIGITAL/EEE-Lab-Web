"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";

import type { ViewerChip } from "@eee/schemas";

import { MobileNav } from "@/components/layout/mobile-nav";
import { UserMenu } from "@/components/layout/user-menu";
import { Button } from "@/components/ui/button";
import type { NavItem } from "@/config/nav";
import {
  hasSignedInHint,
  readCachedViewer,
  VIEWER_CHIP_QUERY_KEY,
  writeCachedViewer,
} from "@/features/auth/viewer-cache";

// useLayoutEffect warns during SSR; it only matters in the browser.
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

async function fetchViewerChip(): Promise<ViewerChip | null> {
  const res = await fetch("/api/auth/session", { credentials: "same-origin" });
  if (!res.ok) return null;
  const json = (await res.json()) as { ok?: boolean; data?: ViewerChip | null };
  const viewer = json.ok ? (json.data ?? null) : null;
  writeCachedViewer(viewer);
  return viewer;
}

/**
 * Public header's account area. Public pages stay ISR/CDN-cacheable (no per-user HTML), so the
 * signed-in state is resolved in the browser:
 * - a pre-paint script (`SIGNED_IN_HINT_SCRIPT`) hides "Sign in / Join" when the
 *   `eee_signed_in` hint cookie exists, showing an avatar placeholder instead;
 * - the last known chip (cached after sign-in / by the portal) shows immediately;
 * - `/api/auth/session` refreshes it in the background. Anonymous visitors make no API call.
 */
export function HeaderAuthControls({
  items,
  initialViewer = null,
}: {
  items: NavItem[];
  initialViewer?: ViewerChip | null;
}) {
  const [hint, setHint] = useState<{
    ready: boolean;
    signedIn: boolean;
    cached: ViewerChip | null;
  }>({ ready: false, signedIn: false, cached: null });

  useIsoLayoutEffect(() => {
    const signedIn = hasSignedInHint();
    if (!signedIn) writeCachedViewer(null); // session ended elsewhere (expiry, other tab)
    setHint({ ready: true, signedIn, cached: signedIn ? readCachedViewer() : null });
  }, []);

  const { data, isFetched } = useQuery({
    queryKey: VIEWER_CHIP_QUERY_KEY,
    queryFn: fetchViewerChip,
    enabled: hint.signedIn && initialViewer === null,
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
    retry: false,
  });

  const viewer =
    initialViewer ?? (hint.signedIn ? (data ?? (isFetched ? null : hint.cached)) : null);
  // Signed in as far as we know: hint cookie present and the session check hasn't said otherwise.
  const looksSignedIn = Boolean(viewer) || (hint.signedIn && !isFetched);

  useEffect(() => {
    if (!hint.ready) return;
    document.documentElement.toggleAttribute("data-signed-in", looksSignedIn);
  }, [hint.ready, looksSignedIn]);

  return (
    <>
      {viewer ? (
        <UserMenu viewer={viewer} />
      ) : looksSignedIn ? (
        <AvatarPlaceholder />
      ) : (
        <>
          {/* Before hydration the pre-paint script swaps these for the placeholder. */}
          <span className="auth-skel">
            <AvatarPlaceholder />
          </span>
          <Button variant="ghost" size="sm" asChild className="auth-anon hidden sm:inline-flex">
            <Link href="/sign-in">Sign in</Link>
          </Button>
          <Button size="sm" asChild className="auth-anon press hidden sm:inline-flex">
            <Link href="/sign-up">
              Join <ArrowRight className="size-4" />
            </Link>
          </Button>
        </>
      )}
      <MobileNav items={items} viewer={viewer} />
    </>
  );
}

function AvatarPlaceholder() {
  return (
    <span
      aria-hidden="true"
      className="bg-muted ml-1 block size-8 shrink-0 animate-pulse rounded-full"
    />
  );
}
