import Link from "next/link";
import { ArrowUpRight, Award, Coins, Medal, Sparkles, Trophy } from "lucide-react";

import { ACHIEVEMENT_KIND_LABEL, type AchievementKind, type AchievementPublic } from "@eee/schemas";

import { MaterialsWatermark } from "@/components/eee/materials-watermark";
import { Spotlight } from "@/components/astryx/spotlight";
import { Badge } from "@/components/ui/badge";
import { formatCurrencyBDT } from "@/lib/format";
import { cn } from "@/lib/utils";

const KIND_ICON = {
  award: Award,
  grant: Coins,
  competition: Trophy,
  scholarship: Medal,
  recognition: Sparkles,
} as const;

export const ACHIEVEMENT_KIND_STYLE: Record<
  AchievementKind,
  { iconBox: string; badge: string; bar: string }
> = {
  award: {
    iconBox: "bg-amber-500/12 text-amber-600 dark:text-amber-400",
    badge: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    bar: "from-amber-500/55 via-amber-400/25 to-transparent",
  },
  grant: {
    iconBox: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
    badge: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    bar: "from-emerald-500/55 via-emerald-400/25 to-transparent",
  },
  competition: {
    iconBox: "bg-copper/14 text-copper",
    badge: "border-copper/35 bg-copper/10 text-copper",
    bar: "from-copper/60 via-copper/25 to-transparent",
  },
  scholarship: {
    iconBox: "bg-sky-500/12 text-sky-600 dark:text-sky-400",
    badge: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
    bar: "from-sky-500/55 via-sky-400/25 to-transparent",
  },
  recognition: {
    iconBox: "bg-primary/12 text-primary",
    badge: "border-primary/30 bg-primary/10 text-primary",
    bar: "from-primary/55 via-trace/35 to-transparent",
  },
};

function safeHttpUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  return /^https?:\/\//i.test(url.trim()) ? url.trim() : null;
}

export function AchievementItem({
  item,
  variant = "row",
}: {
  item: AchievementPublic;
  variant?: "row" | "card";
}) {
  const IconCmp = KIND_ICON[item.kind];
  const style = ACHIEVEMENT_KIND_STYLE[item.kind];
  const externalHref = safeHttpUrl(item.link);

  if (variant === "card") {
    return (
      <Spotlight variant="card" className="h-full rounded-xl">
        <article
          id={item.id}
          className="glow-card bg-card hover:border-foreground/20 relative isolate flex h-full min-w-0 flex-col gap-4 overflow-hidden rounded-xl border p-5 transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:shadow-md sm:p-6"
        >
          <span
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-x-0 top-0 z-0 h-[2px] bg-gradient-to-r",
              style.bar,
            )}
          />
          <MaterialsWatermark className="text-primary/[0.045] pointer-events-none -bottom-6 -right-8 z-0 h-28 w-auto dark:text-sky-200/[0.04]" />

          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span
                className={cn(
                  "flex size-10 shrink-0 items-center justify-center rounded-lg",
                  style.iconBox,
                )}
              >
                <IconCmp className="size-5" aria-hidden="true" />
              </span>
              <Badge
                variant="outline"
                className={cn(
                  "num h-5 rounded px-2 text-[10px] font-semibold uppercase tracking-wider",
                  style.badge,
                )}
              >
                {ACHIEVEMENT_KIND_LABEL[item.kind]}
              </Badge>
            </div>
            <span className="num text-muted-foreground bg-muted/60 rounded-md px-2 py-0.5 text-xs font-medium">
              {item.year}
            </span>
          </div>

          <div className="relative z-10 flex flex-1 flex-col gap-2">
            <h3 className="font-display text-balance text-[17px] font-semibold leading-snug">
              {item.title}
            </h3>
            {item.awardedBy || item.amount ? (
              <p className="text-muted-foreground text-xs leading-relaxed">
                {item.awardedBy ? <span>{item.awardedBy}</span> : null}
                {item.amount ? (
                  <span className="num font-medium">
                    {item.awardedBy ? " · " : ""}
                    {formatCurrencyBDT(item.amount)}
                  </span>
                ) : null}
              </p>
            ) : null}
            {item.description ? (
              <p className="text-muted-foreground line-clamp-3 text-pretty text-sm leading-relaxed">
                {item.description}
              </p>
            ) : null}
          </div>

          {item.recipients.length > 0 || externalHref ? (
            <div className="relative z-10 mt-auto flex flex-wrap items-center justify-between gap-2 border-t pt-3.5 text-xs">
              {item.recipients.length > 0 ? (
                <span className="flex min-w-0 flex-wrap gap-x-1.5">
                  {item.recipients.map((r, i) => (
                    <span key={r.personId}>
                      {r.slug ? (
                        <Link
                          href={`/people/${r.slug}`}
                          className="text-primary font-medium hover:underline"
                        >
                          {r.name}
                        </Link>
                      ) : (
                        <span className="font-medium">{r.name}</span>
                      )}
                      {i < item.recipients.length - 1 ? "," : ""}
                    </span>
                  ))}
                </span>
              ) : (
                <span className="text-muted-foreground">MRSL Milestone</span>
              )}
              {externalHref ? (
                <a
                  href={externalHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary inline-flex shrink-0 items-center gap-1 font-medium hover:underline"
                >
                  Details <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </a>
              ) : null}
            </div>
          ) : null}
        </article>
      </Spotlight>
    );
  }

  return (
    <li
      id={item.id}
      className="grid grid-cols-[40px_minmax(0,1fr)] gap-4 border-b py-5 last:border-b-0 sm:grid-cols-[72px_44px_minmax(0,1fr)] sm:gap-5"
    >
      <div className="hidden pt-1 sm:block">
        <span className="num bg-muted/70 text-muted-foreground inline-block rounded-md px-2 py-0.5 text-xs font-medium">
          {item.year}
        </span>
      </div>
      <span
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-lg sm:size-11",
          style.iconBox,
        )}
      >
        <IconCmp className="size-5" aria-hidden="true" />
      </span>
      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-balance text-[15px] font-semibold leading-snug sm:text-base">
            {item.title}
          </span>
          <Badge
            variant="outline"
            className={cn(
              "num h-5 rounded px-1.5 text-[10px] font-semibold uppercase tracking-wider",
              style.badge,
            )}
          >
            {ACHIEVEMENT_KIND_LABEL[item.kind]}
          </Badge>
          <span className="num text-muted-foreground text-xs sm:hidden">{item.year}</span>
        </div>
        {item.awardedBy || item.amount ? (
          <span className="text-muted-foreground text-sm">
            {item.awardedBy ? <>{item.awardedBy}</> : null}
            {item.amount ? (
              <span className="num">
                {item.awardedBy ? " · " : ""}
                {formatCurrencyBDT(item.amount)}
              </span>
            ) : null}
          </span>
        ) : null}
        {item.description ? (
          <p className="text-muted-foreground max-w-3xl text-pretty text-sm leading-relaxed">
            {item.description}
          </p>
        ) : null}
        {item.recipients.length > 0 || externalHref ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-sm">
            {item.recipients.length > 0 ? (
              <span className="flex flex-wrap gap-x-2">
                {item.recipients.map((r, i) => (
                  <span key={r.personId}>
                    {r.slug ? (
                      <Link
                        href={`/people/${r.slug}`}
                        className="text-primary font-medium hover:underline"
                      >
                        {r.name}
                      </Link>
                    ) : (
                      <span className="font-medium">{r.name}</span>
                    )}
                    {i < item.recipients.length - 1 ? "," : ""}
                  </span>
                ))}
              </span>
            ) : null}
            {externalHref ? (
              <a
                href={externalHref}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary inline-flex items-center gap-1 text-xs font-medium hover:underline"
              >
                Reference <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </a>
            ) : null}
          </div>
        ) : null}
      </div>
    </li>
  );
}
