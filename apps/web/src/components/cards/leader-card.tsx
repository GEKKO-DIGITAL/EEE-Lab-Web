import Link from "next/link";

import type { PersonPublic } from "@eee/schemas";

import { PersonPhoto } from "@/components/shared/person-photo";
import { cn } from "@/lib/utils";

/**
 * A leadership card: portrait photo (4:5, so the whole head and shoulders show instead of a
 * cropped circle), a numbered position mark that follows the official order (`rank`), and the
 * designation as a badge. Used on the leadership page and the home page.
 */
export function LeaderCard({
  person,
  position,
  size = "md",
  className,
}: {
  person: PersonPublic;
  /** 1-based position in the official order. */
  position: number;
  size?: "lg" | "md" | "sm";
  className?: string;
}) {
  const photo = {
    lg: "w-24 sm:w-28",
    md: "w-20",
    sm: "w-16",
  }[size];
  return (
    <Link
      href={`/people/${person.slug}`}
      className={cn(
        "reveal glow-card bg-card hover:border-foreground/20 focus-visible:ring-ring ease-out-quart group flex h-full items-center gap-4 rounded-xl border p-3.5 transition-[translate,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 sm:p-4",
        className,
      )}
    >
      <div className={cn("relative aspect-[4/5] shrink-0", photo)}>
        <PersonPhoto
          person={person}
          fill
          rounded="rounded-lg"
          sizes={size === "lg" ? "112px" : "80px"}
          className="ring-border ring-1"
        />
        <span
          aria-label={`Position ${position}`}
          className="num bg-primary text-primary-foreground ring-card absolute -left-2 -top-2 grid size-6 place-items-center rounded-full text-[11px] font-semibold tabular-nums shadow-sm ring-2"
        >
          {position}
        </span>
      </div>
      <div className="flex min-w-0 flex-col items-start gap-1.5">
        <span
          className={cn(
            "font-display font-semibold leading-snug",
            size === "lg" ? "text-lg" : "text-[15.5px]",
          )}
        >
          {person.fullName}
        </span>
        {person.designation ? (
          <span className="bg-accent text-accent-foreground rounded-full px-2.5 py-0.5 text-xs font-medium">
            {person.designation}
          </span>
        ) : null}
        {person.headline && size !== "sm" ? (
          <span className="text-muted-foreground text-[13px] leading-snug">{person.headline}</span>
        ) : null}
      </div>
    </Link>
  );
}
