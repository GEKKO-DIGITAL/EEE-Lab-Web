"use client";

import Link from "next/link";
import { ArrowUpRight, FileText, Globe2, GraduationCap, TrendingUp, Users } from "lucide-react";
import * as m from "motion/react-m";

import { CountUp, Spotlight } from "@/components/astryx";
import { cn } from "@/lib/utils";

export type HeroStatItem = {
  id: "students" | "alumni" | "countries";
  label: string;
  value: number;
  href: string;
};

export type HeroPublicationCategory = {
  label: string;
  count?: number | null;
  tone: "blue" | "emerald" | "amber" | "violet" | "cyan" | "slate" | "orange";
};

export type HeroQuartileBar = {
  label: string;
  q1: number;
  q2: number;
  q3: number;
  q4: number;
};

export type HeroPublicationStats = {
  totalPapers: number;
  year: number;
  yearPapers: number;
  /** One Q1–Q4 split bar per index (e.g. ISI, Scopus). */
  quartileBars: HeroQuartileBar[];
  categories: HeroPublicationCategory[];
  href: string;
};

const CATEGORY_TONES: Record<HeroPublicationCategory["tone"], { pill: string; dot: string }> = {
  blue: {
    pill: "border-sky-300/30 bg-sky-400/15 text-sky-100",
    dot: "bg-sky-300",
  },
  emerald: {
    pill: "border-emerald-300/30 bg-emerald-400/15 text-emerald-100",
    dot: "bg-emerald-300",
  },
  amber: {
    pill: "border-amber-300/35 bg-amber-400/15 text-amber-100",
    dot: "bg-amber-300",
  },
  violet: {
    pill: "border-violet-300/35 bg-violet-400/15 text-violet-100",
    dot: "bg-violet-300",
  },
  cyan: {
    pill: "border-cyan-300/35 bg-cyan-400/15 text-cyan-100",
    dot: "bg-cyan-300",
  },
  orange: {
    pill: "border-orange-300/35 bg-orange-400/15 text-orange-100",
    dot: "bg-orange-300",
  },
  slate: {
    pill: "border-slate-300/30 bg-slate-300/10 text-slate-200",
    dot: "bg-slate-300",
  },
};

const META: Record<
  HeroStatItem["id"],
  {
    Icon: typeof Users;
    accent: string;
    bar: string;
    glow: string;
    live?: boolean;
  }
> = {
  students: {
    Icon: Users,
    accent: "text-sky-300 bg-sky-400/15 ring-sky-300/30",
    bar: "from-sky-300 via-cyan-300 to-sky-400",
    glow: "group-hover:bg-sky-400/12",
    live: true,
  },
  alumni: {
    Icon: GraduationCap,
    accent: "text-cyan-200 bg-cyan-400/15 ring-cyan-300/30",
    bar: "from-cyan-300 via-teal-300 to-sky-300",
    glow: "group-hover:bg-cyan-400/12",
  },
  countries: {
    Icon: Globe2,
    accent: "text-amber-200 bg-amber-400/15 ring-amber-300/30",
    bar: "from-amber-300 via-sky-300 to-cyan-300",
    glow: "group-hover:bg-amber-300/10",
  },
};

export function HeroStatsDeck({
  items,
  publications,
}: {
  items: HeroStatItem[];
  publications?: HeroPublicationStats;
}) {
  return (
    <Spotlight
      variant="card"
      className="animate-rise relative self-end overflow-hidden rounded-2xl border border-white/20 bg-[#07164a]/65 p-1.5 shadow-[0_20px_50px_-20px_rgba(3,10,36,0.75)] backdrop-blur-xl [animation-delay:320ms]"
    >
      {/* Subtle internal crystal hex mesh */}
      <svg
        aria-hidden="true"
        viewBox="0 0 360 220"
        fill="none"
        className="pointer-events-none absolute inset-0 h-full w-full text-sky-200/[0.06]"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <pattern id="hero-stat-hex" width="28" height="24" patternUnits="userSpaceOnUse">
            <path
              d="M14 0L28 7V17L14 24L0 17V7Z"
              stroke="currentColor"
              strokeWidth="0.7"
              fill="none"
            />
          </pattern>
        </defs>
        <rect width="360" height="220" fill="url(#hero-stat-hex)" />
      </svg>

      <div className="relative z-10 flex flex-col gap-1.5">
        <dl className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
          {items.map((item, idx) => {
            const { Icon, accent, bar, glow, live } = META[item.id];
            return (
              <m.div
                key={item.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.28 + idx * 0.09, ease: [0.16, 1, 0.3, 1] }}
                className="min-w-0"
              >
                <Link
                  href={item.href}
                  className={cn(
                    "group relative flex h-full flex-col justify-between overflow-hidden rounded-xl border border-white/10 bg-white/[0.04] p-4 transition-all duration-300 hover:-translate-y-0.5 hover:border-sky-200/35 hover:shadow-[0_10px_28px_-12px_rgba(56,189,248,0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300/70 sm:p-5",
                    glow,
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        "inline-flex size-8 items-center justify-center rounded-lg ring-1 transition-transform duration-300 group-hover:scale-110",
                        accent,
                      )}
                    >
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <div className="flex items-center gap-1.5">
                      {live ? (
                        <span className="relative flex size-2" aria-hidden="true">
                          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sky-300 opacity-70" />
                          <span className="relative inline-flex size-2 rounded-full bg-sky-300" />
                        </span>
                      ) : null}
                      <ArrowUpRight
                        className="size-3.5 text-sky-200/60 transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-white"
                        aria-hidden="true"
                      />
                    </div>
                  </div>

                  <div className="mt-4">
                    <dd className="font-display bg-gradient-to-b from-white via-white to-sky-200 bg-clip-text text-3xl font-semibold leading-none tracking-tight text-transparent sm:text-4xl">
                      <CountUp value={item.value} duration={1.5 + idx * 0.15} />
                    </dd>
                    <dt className="mt-2 text-[11px] font-medium uppercase tracking-[0.12em] text-sky-100/80 transition-colors group-hover:text-white">
                      {item.label}
                    </dt>
                  </div>

                  {/* Expanding energy trace bar along bottom on hover */}
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute inset-x-0 bottom-0 h-[2px] origin-left scale-x-0 bg-gradient-to-r transition-transform duration-300 ease-out group-hover:scale-x-100",
                      bar,
                    )}
                  />
                </Link>
              </m.div>
            );
          })}
        </dl>

        {publications ? (
          <m.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.55, ease: [0.16, 1, 0.3, 1] }}
            className="min-w-0"
          >
            <Link
              href={publications.href}
              className="group relative flex flex-col gap-3.5 overflow-hidden rounded-xl border border-white/10 bg-white/[0.04] p-4 transition-all duration-300 hover:-translate-y-0.5 hover:border-sky-200/35 hover:bg-sky-400/10 hover:shadow-[0_10px_28px_-12px_rgba(56,189,248,0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300/70 sm:p-5"
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex size-8 items-center justify-center rounded-lg bg-indigo-400/15 text-sky-200 ring-1 ring-sky-300/30 transition-transform duration-300 group-hover:scale-110">
                    <FileText className="size-4" aria-hidden="true" />
                  </span>
                  <div className="flex flex-col">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-sky-100">
                      Research Publications
                    </span>
                    <span className="text-[11px] text-sky-200/70">
                      Indexed journals &amp; quartile mix
                    </span>
                  </div>
                </div>
                <ArrowUpRight
                  className="size-3.5 shrink-0 text-sky-200/60 transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-white"
                  aria-hidden="true"
                />
              </div>

              {/* Total + Current Year split */}
              <dl className="grid grid-cols-2 gap-3 border-t border-white/10 pt-3.5">
                <div className="min-w-0">
                  <dd className="font-display bg-gradient-to-b from-white via-white to-sky-200 bg-clip-text text-3xl font-semibold leading-none tracking-tight text-transparent sm:text-4xl">
                    <CountUp value={publications.totalPapers} duration={1.7} />
                  </dd>
                  <dt className="mt-1.5 text-[11px] font-medium uppercase tracking-[0.12em] text-sky-100/80 transition-colors group-hover:text-white">
                    Total papers
                  </dt>
                </div>

                <div className="min-w-0 border-l border-white/10 pl-3.5">
                  <dd className="flex items-baseline gap-1.5">
                    <span className="font-display bg-gradient-to-b from-white via-white to-amber-200 bg-clip-text text-3xl font-semibold leading-none tracking-tight text-transparent sm:text-4xl">
                      <CountUp value={publications.yearPapers} duration={1.85} />
                    </span>
                    <TrendingUp className="size-3.5 text-amber-300" aria-hidden="true" />
                  </dd>
                  <dt className="mt-1.5 text-[11px] font-medium uppercase tracking-[0.12em] text-sky-100/80 transition-colors group-hover:text-white">
                    In {publications.year}
                  </dt>
                </div>
              </dl>

              {/* Quartile split bars, one per index */}
              {publications.quartileBars.map((bar) => (
                <QuartileSplitBar key={bar.label} bar={bar} />
              ))}

              {/* Indexing badges (ISI, Scopus) */}
              {publications.categories.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {publications.categories.map((cat) => {
                    const tone = CATEGORY_TONES[cat.tone];
                    return (
                      <span
                        key={cat.label}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide",
                          tone.pill,
                        )}
                      >
                        <span
                          className={cn("size-1.5 rounded-full", tone.dot)}
                          aria-hidden="true"
                        />
                        <span>{cat.label}</span>
                        {cat.count != null ? (
                          <span className="font-semibold text-white">{cat.count}</span>
                        ) : null}
                      </span>
                    );
                  })}
                </div>
              ) : null}

              {/* Expanding energy trace bar along bottom on hover */}
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-[2px] origin-left scale-x-0 bg-gradient-to-r from-sky-300 via-amber-300 to-violet-300 transition-transform duration-300 ease-out group-hover:scale-x-100"
              />
            </Link>
          </m.div>
        ) : null}
      </div>
    </Spotlight>
  );
}

const SEGMENT_STYLE = {
  Q1: { text: "text-amber-200", bar: "from-amber-400 to-orange-400" },
  Q2: { text: "text-violet-200", bar: "from-violet-400 to-indigo-400" },
  Q3: { text: "text-cyan-200", bar: "from-cyan-400 to-sky-400" },
  Q4: { text: "text-slate-200", bar: "from-slate-300 to-slate-400" },
} as const;

function QuartileSplitBar({ bar }: { bar: HeroQuartileBar }) {
  const total = bar.q1 + bar.q2 + bar.q3 + bar.q4;
  if (total === 0) return null;
  const segments = (["Q1", "Q2", "Q3", "Q4"] as const).map((key) => {
    const count = bar[key.toLowerCase() as "q1" | "q2" | "q3" | "q4"];
    return { key, count, pct: Number(((count / total) * 100).toFixed(1)), ...SEGMENT_STYLE[key] };
  });
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px]">
        <span className="w-12 shrink-0 font-semibold uppercase tracking-wider text-sky-100">
          {bar.label}
        </span>
        {segments.map((seg) => (
          <span key={seg.key} className={cn("font-medium", seg.text)}>
            {seg.key}: {seg.count}
            {seg.count > 0 ? <span className="text-sky-200/70"> ({seg.pct}%)</span> : null}
          </span>
        ))}
      </div>
      <div
        className="flex h-2 w-full overflow-hidden rounded-full bg-white/10"
        role="img"
        aria-label={`${bar.label} quartile distribution: ${segments
          .map((seg) => `${seg.key} ${seg.count} (${seg.pct}%)`)
          .join(", ")}`}
      >
        {segments.map((seg) =>
          seg.count > 0 ? (
            <span
              key={seg.key}
              className={cn("h-full bg-gradient-to-r transition-all duration-500", seg.bar)}
              style={{ width: `${seg.pct}%` }}
            />
          ) : null,
        )}
      </div>
    </div>
  );
}
