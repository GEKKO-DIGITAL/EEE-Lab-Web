"use client";

import { useEffect, useRef } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";

/**
 * "Load more" button that also auto-triggers when scrolled into view.
 * Keeps a button for keyboard users and for when IntersectionObserver is off.
 */
export function LoadMore({
  hasMore,
  loading,
  onLoad,
  auto = true,
  label = "Load more",
}: {
  hasMore: boolean;
  loading: boolean;
  onLoad: () => void;
  auto?: boolean;
  label?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!auto || !hasMore || loading || !ref.current) return;
    const el = ref.current;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) onLoad();
      },
      { rootMargin: "600px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [auto, hasMore, loading, onLoad]);

  if (!hasMore && !loading) return null;
  return (
    <div ref={ref} className="flex justify-center py-6">
      <Button
        variant="outline"
        onClick={onLoad}
        disabled={loading || !hasMore}
        className="min-w-36"
      >
        {loading ? <Loader2 className="size-4 animate-spin" /> : null}
        {loading ? "Loading" : label}
      </Button>
    </div>
  );
}
