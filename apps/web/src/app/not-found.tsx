import Link from "next/link";

import { Logo } from "@/components/eee/logo";
import { Button } from "@/components/ui/button";

/** A small honeycomb with one atom missing: a vacancy defect, i.e. "this page isn't here". */
function VacancyLattice() {
  const a = 22;
  const dx = a * Math.sqrt(3);
  const sites: Array<[number, number]> = [];
  for (let r = -2; r <= 2; r++) {
    for (let c = -3; c <= 3; c++) {
      const cx = c * dx + (r % 2 ? dx / 2 : 0);
      const cy = r * a * 1.5;
      sites.push([cx, cy - a / 2], [cx, cy + a / 2]);
    }
  }
  const round = (n: number) => Math.round(n * 10) / 10;
  const isVacancy = ([x, y]: [number, number]) => Math.abs(x) < 1 && Math.abs(y + a / 2) < 1;
  const bonds: Array<[number, number, number, number, boolean]> = [];
  for (let i = 0; i < sites.length; i++) {
    for (let j = i + 1; j < sites.length; j++) {
      const p = sites[i]!;
      const q = sites[j]!;
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) < a * 1.05) {
        bonds.push([p[0], p[1], q[0], q[1], isVacancy(p) || isVacancy(q)]);
      }
    }
  }
  return (
    <svg viewBox="-150 -80 300 160" aria-hidden="true" className="w-full max-w-md">
      <g strokeLinecap="round">
        {bonds.map(([x1, y1, x2, y2, broken], n) => (
          <line
            key={n}
            x1={round(x1)}
            y1={round(y1)}
            x2={round(x2)}
            y2={round(y2)}
            stroke="currentColor"
            strokeWidth={1.2}
            strokeDasharray={broken ? "2 4" : undefined}
            className={broken ? "text-destructive/50" : "text-primary/25"}
          />
        ))}
      </g>
      {sites.map((s, n) =>
        isVacancy(s) ? (
          <circle
            key={n}
            cx={round(s[0])}
            cy={round(s[1])}
            r={6}
            fill="none"
            stroke="currentColor"
            strokeDasharray="2 3"
            className="text-destructive animate-pulse"
          />
        ) : (
          <circle
            key={n}
            cx={round(s[0])}
            cy={round(s[1])}
            r={3.4}
            fill="currentColor"
            className="text-primary/45"
          />
        ),
      )}
    </svg>
  );
}

export default function NotFound() {
  return (
    <main className="relative isolate flex min-h-dvh flex-col items-center justify-center gap-8 overflow-hidden px-6 py-16 text-center">
      <Logo withCrest />
      <VacancyLattice />
      <div className="flex flex-col gap-2">
        <span className="num text-muted-foreground text-xs uppercase tracking-[0.2em]">
          404 · Vacancy defect
        </span>
        <h1 className="text-3xl font-semibold tracking-tight">
          This page is missing from the lattice
        </h1>
        <p className="text-muted-foreground max-w-sm text-pretty">
          It may have moved or been removed. Try the home page, or search the lab's people,
          publications and news.
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        <Button asChild className="press">
          <Link href="/">Go home</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/search">Search</Link>
        </Button>
        <Button variant="ghost" asChild>
          <Link href="/people/students">People</Link>
        </Button>
      </div>
    </main>
  );
}
