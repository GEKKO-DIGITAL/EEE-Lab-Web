"use client";

import Link from "next/link";
import { ArrowUpRight, Globe2, GraduationCap, Users } from "lucide-react";
import * as m from "motion/react-m";

import { BorderBeam, CountUp, Spotlight } from "@/components/astryx";
import { cn } from "@/lib/utils";

export type HeroStatItem = {
  id: "students" | "alumni" | "countries";
  label: string;
  value: number;
  href: string;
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

export function HeroStatsDeck({ items }: { items: HeroStatItem[] }) {
  return (
    <Spotlight
      variant="card"
      className="animate-rise relative self-end overflow-hidden rounded-2xl border border-white/20 bg-[#07164a]/65 p-1.5 shadow-[0_20px_50px_-20px_rgba(3,10,36,0.75)] backdrop-blur-xl [animation-delay:320ms]"
    >
      <BorderBeam className="opacity-75" />
      {/* Subtle internal crystal hex mesh */}
      <svg
        aria-hidden="true"
        viewBox="0 0 360 120"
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
        <rect width="360" height="120" fill="url(#hero-stat-hex)" />
      </svg>

      <dl className="relative z-10 grid grid-cols-1 gap-1.5 sm:grid-cols-3">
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
    </Spotlight>
  );
}
