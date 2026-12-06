import Link from "next/link";

import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

/** Molecular-network mark taken from the MRSL banner: a bonded cluster of atoms. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={cn("size-9", className)}>
      <rect width="64" height="64" rx="14" className="fill-primary" />
      <g className="stroke-primary-foreground/70" strokeWidth="2.6" strokeLinecap="round">
        <path d="M22 40L32 30M32 30L44 22M32 30L40 44M22 40L18 28" />
      </g>
      <circle cx="32" cy="30" r="6.5" className="fill-primary-foreground" />
      <circle cx="44" cy="22" r="4.5" className="fill-trace" />
      <circle cx="40" cy="44" r="5" className="fill-primary-foreground" />
      <circle cx="22" cy="40" r="4.2" className="fill-trace" />
      <circle cx="18" cy="28" r="3.2" className="fill-primary-foreground" />
    </svg>
  );
}

export function Logo({
  href = "/",
  compact = false,
  inverse = false,
  className,
}: {
  href?: string;
  compact?: boolean;
  /** Light text for dark bands (footer). */
  inverse?: boolean;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn("flex items-center gap-3", className)}
      aria-label={compact ? `${siteConfig.name} home` : undefined}
    >
      <LogoMark />
      {!compact ? (
        <span className="flex flex-col leading-none">
          <span
            className={cn(
              "font-display text-[19px] font-semibold tracking-tight",
              inverse && "text-white",
            )}
          >
            {siteConfig.shortName}
          </span>
          <span
            className={cn(
              "mt-1 text-[10.5px] font-medium uppercase tracking-[0.12em]",
              inverse ? "text-sky-200" : "text-muted-foreground",
            )}
          >
            {siteConfig.tagline}
          </span>
        </span>
      ) : null}
    </Link>
  );
}
