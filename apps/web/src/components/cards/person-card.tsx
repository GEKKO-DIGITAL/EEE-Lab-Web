import Link from "next/link";

import { LAB_ROLE_LABEL, type PersonPublic } from "@eee/schemas";

import { PersonPhoto } from "@/components/shared/person-photo";
import type { ProfileKind } from "@/components/eee/profile-icon";
import { flagOf } from "@/lib/country";
import { cn } from "@/lib/utils";

/**
 * How a person is labelled and where "back" goes, the same on every page. Leadership (Advisory
 * Board, Joint Directors) is labelled by its group, never by the record type.
 */
export function personRole(p: Pick<PersonPublic, "type" | "leadershipGroup" | "mentor">): {
  label: string;
  backHref: string;
  backLabel: string;
} {
  if (p.leadershipGroup === "advisory")
    return {
      label: "Advisory Board",
      backHref: "/leadership/advisory-board",
      backLabel: "Advisory Board",
    };
  if (p.leadershipGroup === "joint-director")
    return {
      label: "Joint Director",
      backHref: "/leadership/board-of-directors",
      backLabel: "Board of Directors",
    };
  if (p.type === "teacher")
    return { label: "Supervisor", backHref: "/people/teachers", backLabel: "Supervisors" };
  if (p.type === "staff") return { label: "Advisor", backHref: "/people", backLabel: "People" };
  if (p.type === "alumni" && p.mentor)
    return { label: "Mentor", backHref: "/people/mentors", backLabel: "Mentors" };
  if (p.type === "alumni")
    return { label: "Alumni", backHref: "/people/alumni", backLabel: "Alumni" };
  return { label: "Student", backHref: "/people/students", backLabel: "Students" };
}

export function personSubtitle(p: PersonPublic) {
  if (p.leadershipGroup || p.type === "teacher" || p.type === "staff")
    return p.designation ?? personRole(p).label;
  if (p.type === "alumni")
    return (
      [p.currentPosition, p.currentOrganization].filter(Boolean).join(" · ") ||
      (p.mentor ? "Mentor" : p.batch ? `Batch ${p.batch}` : "Alumni")
    );
  return (
    [
      p.labRole ? LAB_ROLE_LABEL[p.labRole] : null,
      p.batch ? `Batch ${p.batch}` : null,
      p.labRole ? null : p.headline,
    ]
      .filter(Boolean)
      .join(" · ") || "Student"
  );
}

/** Shared layout for home-page spotlight cards and their "Upcoming" placeholders. */
export const SPOTLIGHT_CARD_PHOTO = "aspect-square w-full shrink-0 border-b";
export const SPOTLIGHT_CARD_TEXT =
  "flex min-h-[5.5rem] w-full min-w-0 flex-col items-center gap-0.5 px-2 pb-3 pt-2";
export const SPOTLIGHT_CARD_NAME =
  "font-display w-full truncate text-sm font-semibold leading-snug";
export const SPOTLIGHT_CARD_SUB = "text-muted-foreground text-xs leading-snug";

export function PersonCard({
  person,
  className,
  variant = "portrait",
}: {
  person: PersonPublic;
  className?: string;
  /**
   * `portrait` = tall 4:5 photo card (directory grids).
   * `compact` = vertical mini card for home-page spotlights, matching the "Upcoming" placeholders.
   */
  variant?: "portrait" | "compact";
}) {
  const isAlumni = person.type === "alumni";
  const country = isAlumni ? person.country?.trim() || null : null;
  const flag = country ? flagOf(country) : "";
  const gradYear = isAlumni ? person.graduationYear : null;
  const extra =
    country || gradYear ? (
      <div className="mt-1 flex flex-wrap items-center gap-1">
        {gradYear ? (
          <span className="num bg-muted text-muted-foreground inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium">
            Graduated {gradYear}
          </span>
        ) : null}
        {country ? (
          <span
            className="bg-muted text-muted-foreground inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
            title={country}
          >
            {flag ? <span aria-hidden="true">{flag}</span> : null}
            <span className="truncate">{country}</span>
          </span>
        ) : null}
      </div>
    ) : person.researchAreaNames[0] ? (
      <span className="text-muted-foreground/80 mt-1 truncate text-xs">
        {person.researchAreaNames[0]}
      </span>
    ) : null;

  if (variant === "compact") {
    // Vertical mini card for the home-page spotlights: three slots side by side in a
    // half-width panel, photo filling the card width.
    return (
      <Link
        href={`/people/${person.slug}`}
        className={cn(
          "glow-card bg-card ease-out-quart hover:border-primary/35 focus-visible:ring-ring group relative isolate flex h-full min-w-0 flex-col items-center overflow-hidden rounded-xl border text-center transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2",
          className,
        )}
      >
        <span
          aria-hidden="true"
          className="from-primary/45 via-trace/40 pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r to-transparent opacity-70 transition-opacity group-hover:opacity-100"
        />
        {/* Photo runs edge to edge (no inset gap); square crop keeps faces in frame. Layout is
            shared with the "Upcoming" placeholder (SPOTLIGHT_CARD_*) so a row always matches. */}
        <div className={cn(SPOTLIGHT_CARD_PHOTO, "bg-surface-2 relative overflow-hidden")}>
          <PersonPhoto
            person={person}
            fill
            rounded="rounded-none"
            sizes="(max-width: 640px) 45vw, 200px"
          />
        </div>
        <div className={SPOTLIGHT_CARD_TEXT}>
          <span className={cn(SPOTLIGHT_CARD_NAME, "group-hover:text-primary transition-colors")}>
            {person.fullName}
          </span>
          <span className={cn(SPOTLIGHT_CARD_SUB, "line-clamp-2")}>{personSubtitle(person)}</span>
          {country || gradYear ? (
            <div className="mt-1 flex flex-wrap items-center justify-center gap-1">
              {gradYear ? (
                <span className="num bg-muted text-muted-foreground inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium">
                  Graduated {gradYear}
                </span>
              ) : null}
              {country ? (
                <span
                  className="bg-muted text-muted-foreground inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium"
                  title={country}
                >
                  {flag ? <span aria-hidden="true">{flag}</span> : null}
                  <span className="truncate">{country}</span>
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
      </Link>
    );
  }

  return (
    <Link
      href={`/people/${person.slug}`}
      className={cn(
        "reveal glow-card bg-card ease-out-quart hover:border-foreground/20 focus-visible:ring-ring group flex flex-col gap-3 rounded-xl border p-3 transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 sm:p-4",
        className,
      )}
    >
      <div className="bg-surface-2 relative aspect-[4/5] w-full overflow-hidden rounded-lg">
        <PersonPhoto person={person} fill rounded="rounded-lg" sizes="240px" />
        {person.type === "teacher" && person.rank <= 6 ? (
          <span className="num bg-background/85 text-foreground absolute left-2 top-2 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider backdrop-blur">
            Area head
          </span>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate text-[15px] font-semibold leading-tight">{person.fullName}</span>
        <span className="text-muted-foreground truncate text-[13px]">{personSubtitle(person)}</span>
        {extra}
      </div>
    </Link>
  );
}

export function PersonChip({
  name,
  slug,
  kind = "student",
  sub,
  photoPath,
  size = "sm",
}: {
  name: string;
  slug?: string;
  kind?: ProfileKind;
  sub?: string | null;
  /** Resolved browser URL or `/public` path for the directory photo. */
  photoPath?: string | null;
  size?: "xs" | "sm" | "md" | "lg";
}) {
  const inner = (
    <>
      <PersonPhoto
        person={{ photoPath, fullName: name, type: kind }}
        kind={kind}
        size={size}
        sizes={size === "lg" ? "56px" : "40px"}
      />
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-sm font-medium">{name}</span>
        {sub ? <span className="text-muted-foreground truncate text-xs">{sub}</span> : null}
      </span>
    </>
  );
  if (slug) {
    return (
      <Link
        href={`/people/${slug}`}
        className="hover:bg-accent/60 flex items-center gap-2.5 rounded-lg p-1"
      >
        {inner}
      </Link>
    );
  }
  return <span className="flex items-center gap-2.5 p-1">{inner}</span>;
}
