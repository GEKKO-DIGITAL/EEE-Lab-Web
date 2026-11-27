import Link from "next/link";

import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={cn("size-8", className)}>
      <rect width="64" height="64" rx="14" className="fill-primary" />
      <path
        d="M10 36h10l4-14 8 24 6-18 4 8h12"
        className="stroke-primary-foreground"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <circle cx="54" cy="36" r="3.5" className="fill-trace" />
    </svg>
  );
}

export function Logo({
  href = "/",
  compact = false,
  className,
}: {
  href?: string;
  compact?: boolean;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn("flex items-center gap-2.5", className)}
      aria-label={compact ? `${siteConfig.name} home` : undefined}
    >
      <LogoMark />
      {!compact ? (
        <span className="flex flex-col leading-none">
          <span className="text-[15px] font-semibold tracking-tight">{siteConfig.name}</span>
          <span className="num text-muted-foreground mt-0.5 text-[10px] uppercase tracking-[0.14em]">
            {siteConfig.tagline}
          </span>
        </span>
      ) : null}
    </Link>
  );
}
