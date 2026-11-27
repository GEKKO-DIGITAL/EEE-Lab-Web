import { cn } from "@/lib/utils";

/** A light that travels around the edge of its (relative, rounded) parent. CSS only. */
export function BorderBeam({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn("border-beam", className)} />;
}
