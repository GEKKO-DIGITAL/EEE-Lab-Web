import Link from "next/link";
import { Quote } from "lucide-react";

import { advisorySeatOf, type PersonPublic } from "@eee/schemas";

import { Spotlight } from "@/components/astryx";
import { LeaderMessagePreview } from "@/components/cards/leader-message-preview";
import { MaterialsWatermark } from "@/components/eee/materials-watermark";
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
  seat,
  clampMessage = false,
  className,
}: {
  person: PersonPublic;
  size?: Size;
  /** Role on the body the card sits in, e.g. "Chairman" or "Member" of the Advisory Board. */
  seat?: string;
  /** Clamp long messages to a few lines with a "Read full message" dialog, so cards stay even. */
  clampMessage?: boolean;
  className?: string;
}) {
  const vertical = size === "xl";
  const featured = vertical || seat === "Chairman";
  return (
    <Spotlight variant="card" className="h-full rounded-xl">
      <article
        className={cn(
          "reveal glow-card leader-card bg-card hover:border-primary/35 has-[a:focus-visible]:ring-ring ease-out-quart group relative isolate flex h-full gap-4 overflow-hidden rounded-xl border transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_16px_38px_-18px_color-mix(in_oklab,var(--primary)_32%,transparent)] has-[a:focus-visible]:ring-2",
          vertical
            ? "border-primary/30 flex-col items-center p-6 text-center shadow-sm sm:flex-row sm:items-start sm:text-left"
            : "items-start p-3.5 sm:p-4",
          className,
        )}
      >
        {/* Top accent energy line */}
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-x-0 top-0 z-0 h-[2px] transition-opacity duration-300",
            featured
              ? "from-primary/90 via-trace/80 bg-gradient-to-r to-transparent opacity-100"
              : "from-primary/45 via-trace/40 bg-gradient-to-r to-transparent opacity-70 group-hover:opacity-100",
          )}
        />
        {/* Ambient radial corner glow */}
        <span
          aria-hidden="true"
          className="bg-primary/[0.05] group-hover:bg-trace/[0.09] pointer-events-none absolute -right-10 -top-10 z-0 size-44 rounded-full blur-2xl transition-all duration-500 group-hover:scale-125 dark:bg-sky-400/[0.07] dark:group-hover:bg-sky-300/[0.12]"
        />
        {/* Animated graphene lattice watermark */}
        <MaterialsWatermark
          className={cn(
            "leader-card-watermark text-primary/[0.075] group-hover:text-primary/[0.13] pointer-events-none -bottom-5 -right-6 z-0 w-auto transition-all duration-500 ease-out group-hover:-translate-y-1 group-hover:translate-x-0.5 group-hover:scale-[1.06] dark:text-sky-200/[0.065] dark:group-hover:text-sky-200/[0.12]",
            { xl: "h-44", lg: "h-36", md: "h-28" }[size],
          )}
        />
        {/* Portrait frame with subtle hover halo and micro-zoom */}
        <div
          className={cn(
            "ring-border/90 group-hover:ring-primary/45 relative z-10 aspect-[4/5] shrink-0 overflow-hidden rounded-lg ring-1 transition-all duration-300 group-hover:shadow-md",
            { xl: "w-32 sm:w-36", lg: "w-24 sm:w-28", md: "w-20 sm:w-[88px]" }[size],
          )}
        >
          <PersonPhoto
            person={person}
            fill
            rounded="rounded-lg"
            sizes={size === "md" ? "88px" : "144px"}
            className="transition-transform duration-500 ease-out group-hover:scale-[1.04]"
          />
        </div>
        <div
          className={cn(
            "z-10 flex min-w-0 flex-1 flex-col gap-1.5",
            vertical ? "items-center sm:items-start" : "items-start",
          )}
        >
          {seat ? (
            <span className="text-muted-foreground inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider">
              {seat === "Chairman" ? (
                <span
                  className="bg-primary inline-block size-1.5 rounded-full"
                  aria-hidden="true"
                />
              ) : null}
              {seat}
            </span>
          ) : null}
          {person.designation ? (
            <span
              className={cn(
                "rounded-full px-2.5 py-0.5 text-xs font-semibold transition-transform duration-300 group-hover:translate-x-0.5",
                vertical || seat === "Chairman"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "bg-accent text-accent-foreground",
              )}
            >
              {person.designation}
            </span>
          ) : null}
          <Link
            href={`/people/${person.slug}`}
            className={cn(
              "font-display group-hover:text-primary font-semibold leading-snug transition-colors after:absolute after:inset-0 focus-visible:outline-none",
              { xl: "text-2xl", lg: "text-lg", md: "text-base" }[size],
            )}
          >
            {person.fullName}
          </Link>
          {person.headline && size !== "md" ? (
            <span className="text-muted-foreground text-[13px] leading-snug">
              {person.headline}
            </span>
          ) : null}
          {person.staffId && size !== "md" ? (
            <span className="num text-muted-foreground text-xs">ID-{person.staffId}</span>
          ) : null}
          {person.message?.trim() ? (
            clampMessage ? (
              <LeaderMessagePreview
                person={{
                  message: person.message,
                  fullName: person.fullName,
                  designation: person.designation,
                  staffId: person.staffId,
                  slug: person.slug,
                }}
                seat={seat}
                size={size}
              />
            ) : (
              <blockquote
                className={cn(
                  "text-foreground/85 border-primary/30 relative mt-1.5 w-full border-l-2 pl-3 text-left text-[13.5px] italic leading-relaxed",
                  size === "xl" && "sm:text-[14.5px]",
                )}
              >
                <Quote
                  className="text-primary/35 absolute -left-2 -top-2 size-3.5 bg-[var(--card)] not-italic"
                  aria-hidden="true"
                />
                <p className="whitespace-pre-line break-words">{person.message}</p>
              </blockquote>
            )
          ) : null}
        </div>
      </article>
    </Spotlight>
  );
}

/**
 * Advisory Board laid out by precedence (the list arrives ordered by `rank`): the first seat
 * (Vice-Chancellor) alone on top, the next two (Pro-Vice-Chancellor, Treasurer) below, the rest
 * after them. Reads as a hierarchy on every screen size without any numbering. The first seat
 * chairs the board; every other seat is a member.
 */
export function LeadershipTiers({ board }: { board: PersonPublic[] }) {
  if (board.length === 0) return null;
  const [head, ...rest] = board;
  const second = rest.slice(0, 2);
  const third = rest.slice(2);
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="w-full max-w-3xl">
        <LeaderCard
          person={head!}
          size="xl"
          seat={advisorySeatOf(head!.designation, 0)}
          clampMessage
        />
      </div>
      {second.length ? (
        <ul className="grid w-full gap-4 md:grid-cols-2">
          {second.map((p, idx) => (
            <li key={p.id}>
              <LeaderCard
                person={p}
                size="lg"
                seat={advisorySeatOf(p.designation, idx + 1)}
                clampMessage
              />
            </li>
          ))}
        </ul>
      ) : null}
      {third.length ? (
        <ul className="flex w-full flex-wrap justify-center gap-4">
          {third.map((p, idx) => (
            <li key={p.id} className="w-full md:w-[calc(50%-0.5rem)]">
              <LeaderCard
                person={p}
                size="lg"
                seat={advisorySeatOf(p.designation, second.length + idx + 1)}
                clampMessage
              />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
