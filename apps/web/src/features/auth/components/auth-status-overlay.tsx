"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { Waveform } from "@/components/eee/waveform";

type Props = {
  open: boolean;
  title: string;
  description?: string;
};

/**
 * Full-screen auth transition overlay featuring the EEE oscilloscope sine wave,
 * matching the student pending verification aesthetic. Portaled to `document.body`
 * so ancestors with `backdrop-filter` (e.g. sticky glass headers) cannot trap it.
 */
export function AuthStatusOverlay({ open, title, description }: Props) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!open || !mounted) return null;

  return createPortal(
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="bg-background/80 fixed inset-0 z-50 flex items-center justify-center p-6 backdrop-blur-sm"
    >
      <div className="bg-card border-border/80 flex w-full max-w-sm flex-col items-center gap-4 rounded-xl border p-6 text-center shadow-lg">
        <div className="text-primary w-full">
          <Waveform kind="sine" grid animate className="h-14" />
        </div>
        <div className="flex flex-col gap-1">
          <p className="text-base font-semibold tracking-tight">{title}</p>
          {description ? (
            <p className="text-muted-foreground text-pretty text-xs">{description}</p>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}
