"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

/** Tracks the last mounted pathname so same-route refreshes/saves never replay the fade-in. */
let lastPathname: string | null = null;

/**
 * Gentle fade-and-rise for a page's content on client navigation. Rendered
 * by `template.tsx` (which remounts on route changes). First load and same-route
 * refreshes (`router.refresh()` / Server Action `revalidatePath`) are never
 * animated, preventing save flickers. Reduced-motion users get no animation.
 */
export function PageTransition({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const pathname = usePathname();
  const [animate] = useState(() => lastPathname !== null && lastPathname !== pathname);
  useEffect(() => {
    lastPathname = pathname;
  }, [pathname]);
  return <div className={cn(animate && "animate-page-in", className)}>{children}</div>;
}
