import Image from "next/image";
import Link from "next/link";

import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

/**
 * Atoms and bonds of the MRSL mark, redrawn from the lab banner: a navy molecule with a sky-blue
 * partner. Shared with the intro animation so the two always match.
 */
export const LAB_MARK = {
  ink: {
    bonds: [
      [22, 32, 10, 25],
      [22, 32, 16, 47],
      [22, 32, 30, 15],
      [22, 32, 32, 45],
    ],
    atoms: [
      [22, 32, 6.4],
      [10, 25, 4.2],
      [16, 47, 4.4],
      [30, 15, 4.8],
      [32, 45, 5.6],
    ],
  },
  accent: {
    bonds: [
      [46, 30, 42, 17],
      [46, 30, 56, 22],
      [46, 30, 57, 37],
      [46, 30, 46, 45],
    ],
    atoms: [
      [46, 30, 5.2],
      [42, 17, 3.2],
      [56, 22, 3.4],
      [57, 37, 3.4],
      [46, 45, 3.8],
    ],
  },
} as const;

/** The lab mark on a transparent background; colours follow the theme (`--logo-*` tokens). */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="4 8 58 46" aria-hidden="true" className={cn("lab-mark h-9 w-auto", className)}>
      {(["ink", "accent"] as const).map((part) => {
        const color = part === "ink" ? "var(--logo-ink)" : "var(--logo-accent)";
        const m = LAB_MARK[part];
        return (
          <g key={part}>
            <g stroke={color} strokeWidth={part === "ink" ? 2.8 : 2.2} strokeLinecap="round">
              {m.bonds.map(([x1, y1, x2, y2]) => (
                <line key={`${x2}-${y2}`} x1={x1} y1={y1} x2={x2} y2={y2} />
              ))}
            </g>
            {m.atoms.map(([cx, cy, r]) => (
              <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} fill={color} />
            ))}
          </g>
        );
      })}
    </svg>
  );
}

/** International Islamic University Chittagong crest, from iiuc.ac.bd. */
export function IiucCrest({ className, size = 36 }: { className?: string; size?: number }) {
  return (
    <Image
      src="/brand/iiuc-crest.webp"
      alt="International Islamic University Chittagong"
      width={Math.round(size * 0.948)}
      height={size}
      className={cn("shrink-0 select-none", className)}
      priority
    />
  );
}

export function Logo({
  href = "/",
  compact = false,
  inverse = false,
  withCrest = false,
  crestClassName,
  crestSize = 34,
  className,
}: {
  href?: string;
  compact?: boolean;
  /** Light text for dark bands (footer). */
  inverse?: boolean;
  /** Show the IIUC crest after a divider (site header). */
  withCrest?: boolean;
  /** Extra classes for the crest link, e.g. to hide it at breakpoints where space is tight. */
  crestClassName?: string;
  /** Crest height in px (the portal sidebar uses a smaller one to fit its width). */
  crestSize?: number;
  className?: string;
}) {
  return (
    <div
      className={cn("flex min-w-0 items-center gap-2 sm:gap-3", className)}
      // On dark bands the mark switches to its dark-theme colours.
      style={
        inverse
          ? ({ "--logo-ink": "#dce7ff", "--logo-accent": "#6cb8ff" } as React.CSSProperties)
          : undefined
      }
    >
      <Link
        href={href}
        className="group/logo flex items-center gap-2.5"
        aria-label={compact ? `${siteConfig.name} home` : undefined}
      >
        <LogoMark />
        {!compact ? (
          <span className="flex flex-col whitespace-nowrap leading-none">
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
                "mt-1 text-[10.5px] font-medium uppercase tracking-[0.12em] max-[360px]:hidden",
                inverse ? "text-sky-200" : "text-muted-foreground",
              )}
            >
              {siteConfig.tagline}
            </span>
          </span>
        ) : null}
      </Link>
      {withCrest ? (
        <a
          href="https://www.iiuc.ac.bd/"
          target="_blank"
          rel="noopener noreferrer"
          title="International Islamic University Chittagong"
          className={cn("border-border hidden items-center border-l pl-3 sm:flex", crestClassName)}
        >
          <IiucCrest size={crestSize} />
        </a>
      ) : null}
    </div>
  );
}
