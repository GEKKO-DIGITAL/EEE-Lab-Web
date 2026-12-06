import Link from "next/link";
import { Quote } from "lucide-react";

import type { PersonPublic } from "@eee/schemas";

import { PersonPhoto } from "@/components/shared/person-photo";
import { cn } from "@/lib/utils";

type Size = "xl" | "lg" | "md";

/**
 * A leadership card. Photos are 4:5 portraits so the whole head and shoulders show. Seniority is
 * shown by size and placement (see `LeadershipTiers`), not by numbers: `xl` is the head of the
 * university, stacked vertically and centred, like the top of an organisation chart.
 */
export function LeaderCard({
  person,
  size = "md",
  className,
}: {
  person: PersonPublic;
  size?: Size;
  className?: string;
}) {
  const vertical = size === "xl";
  return (
    <Link
      href={`/people/${person.slug}`}
      className={cn(
        "reveal glow-card bg-card hover:border-foreground/20 focus-visible:ring-ring ease-out-quart group flex h-full gap-4 rounded-xl border transition-[translate,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2",
        vertical
          ? "border-primary/25 flex-col items-center p-6 text-center shadow-sm sm:flex-row sm:text-left"
          : "items-center p-3.5 sm:p-4",
        className,
      )}
    >
      <div
        className={cn(
          "relative aspect-[4/5] shrink-0",
          { xl: "w-32 sm:w-36", lg: "w-24 sm:w-28", md: "w-[72px]" }[size],
        )}
      >
        <PersonPhoto
          person={person}
          fill
          rounded="rounded-lg"
          sizes={size === "md" ? "72px" : "144px"}
          className="ring-border ring-1"
        />
      </div>
      <div
        className={cn(
          "flex min-w-0 flex-col gap-1.5",
          vertical ? "items-center sm:items-start" : "items-start",
        )}
      >
        {person.designation ? (
          <span
            className={cn(
              "rounded-full px-2.5 py-0.5 text-xs font-semibold",
              vertical ? "bg-primary text-primary-foreground" : "bg-accent text-accent-foreground",
            )}
          >
            {person.designation}
          </span>
        ) : null}
        <span
          className={cn(
            "font-display font-semibold leading-snug",
            { xl: "text-2xl", lg: "text-lg", md: "text-[15px]" }[size],
          )}
        >
          {person.fullName}
        </span>
        {person.headline && size !== "md" ? (
          <span className="text-muted-foreground text-[13px] leading-snug">{person.headline}</span>
        ) : null}
      </div>
    </Link>
  );
}

/**
 * Advisory Board laid out by precedence (the list arrives ordered by `rank`): the first seat
 * (Vice-Chancellor) alone on top, the next two (Pro-Vice-Chancellor, Treasurer) below, the rest
 * after them. Reads as a hierarchy on every screen size without any numbering.
 */
export function LeadershipTiers({ board }: { board: PersonPublic[] }) {
  if (board.length === 0) return null;
  const [head, ...rest] = board;
  const second = rest.slice(0, 2);
  const third = rest.slice(2);
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="w-full max-w-xl">
        <LeaderCard person={head!} size="xl" />
      </div>
      {second.length ? (
        <ul className="grid w-full max-w-4xl gap-4 sm:grid-cols-2">
          {second.map((p) => (
            <li key={p.id}>
              <LeaderCard person={p} size="lg" />
            </li>
          ))}
        </ul>
      ) : null}
      {third.length ? (
        <ul className="flex w-full flex-wrap justify-center gap-3">
          {third.map((p) => (
            <li key={p.id} className="w-full sm:w-[calc(50%-0.375rem)] lg:w-[calc(33.333%-0.5rem)]">
              <LeaderCard person={p} size="md" />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Messages from leadership: shown only for people whose message an admin has entered. */
export function LeaderMessages({ people }: { people: PersonPublic[] }) {
  const withMessage = people.filter((p) => p.message?.trim());
  if (withMessage.length === 0) return null;
  return (
    <div className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:thin]">
      {withMessage.map((p) => (
        <figure
          key={p.id}
          className="reveal glow-card bg-card flex w-[min(88vw,30rem)] shrink-0 snap-start flex-col gap-4 rounded-xl border p-6"
        >
          <Quote className="text-primary/40 size-7" aria-hidden="true" />
          <blockquote className="text-pretty text-[15px] leading-relaxed">
            {p.message!.length > 420 ? `${p.message!.slice(0, 420).trimEnd()}…` : p.message}
          </blockquote>
          <figcaption className="mt-auto flex items-center gap-3 border-t pt-4">
            <span className="relative block aspect-[4/5] w-10 shrink-0">
              <PersonPhoto person={p} fill rounded="rounded-md" sizes="40px" />
            </span>
            <span className="flex min-w-0 flex-col">
              <Link href={`/people/${p.slug}`} className="text-sm font-semibold hover:underline">
                {p.fullName}
              </Link>
              <span className="text-muted-foreground text-xs">{p.designation}</span>
            </span>
          </figcaption>
        </figure>
      ))}
    </div>
  );
}
