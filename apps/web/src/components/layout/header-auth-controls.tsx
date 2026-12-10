"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";

import type { ViewerChip } from "@eee/schemas";

import { MobileNav } from "@/components/layout/mobile-nav";
import { UserMenu } from "@/components/layout/user-menu";
import { Button } from "@/components/ui/button";
import type { NavItem } from "@/config/nav";

const HINT_COOKIE_RE = /(?:^|;\s*)eee_signed_in=1(?:;|$)/;

async function fetchViewerChip(): Promise<ViewerChip | null> {
  const res = await fetch("/api/auth/session", { credentials: "same-origin" });
  if (!res.ok) return null;
  const json = (await res.json()) as { ok?: boolean; data?: ViewerChip | null };
  return json.ok ? (json.data ?? null) : null;
}

/**
 * Hydrates the public header's signed-in user menu only when the lightweight
 * `eee_signed_in=1` hint cookie is present, keeping all public pages eligible
 * for full-route ISR/CDN caching with zero anonymous API calls.
 */
export function HeaderAuthControls({
  items,
  initialViewer = null,
}: {
  items: NavItem[];
  initialViewer?: ViewerChip | null;
}) {
  const [hasHint, setHasHint] = useState(false);

  useEffect(() => {
    setHasHint(HINT_COOKIE_RE.test(document.cookie));
  }, []);

  const { data } = useQuery({
    queryKey: ["auth", "viewer-chip"],
    queryFn: fetchViewerChip,
    enabled: hasHint && initialViewer === null,
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
    retry: false,
  });

  const viewer = initialViewer ?? (hasHint ? (data ?? null) : null);

  return (
    <>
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
      <MobileNav items={items} viewer={viewer} />
    </>
  );
}
