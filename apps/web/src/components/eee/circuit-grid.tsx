import { cn } from "@/lib/utils";

/**
 * Absolutely-positioned PCB dot grid with a radial fade. Drop it as the first
 * child of a `relative` container. Zero JavaScript.
 */
export function CircuitGrid({ className, fade = true }: { className?: string; fade?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pcb-grid pointer-events-none absolute inset-0 -z-10",
        fade && "pcb-grid-fade",
        className,
      )}
    />
  );
}
