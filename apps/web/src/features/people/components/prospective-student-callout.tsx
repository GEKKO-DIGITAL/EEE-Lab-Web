import Link from "next/link";
import { ArrowRight, BookOpenCheck, Compass, Cpu } from "lucide-react";

import { Spotlight } from "@/components/astryx/spotlight";
import { MaterialsWatermark } from "@/components/eee/materials-watermark";
import { Button } from "@/components/ui/button";
import { resolveOnboarding } from "@/features/site/resources-defaults";
import { getSiteSettings } from "@/features/site/site.repo";

/**
 * Onboarding & prerequisites callout for prospective IIUC EEE students on /people/students.
 * Pure Server Component backed by cached `settings/site` (zero extra client JS or DB collections).
 */
export async function ProspectiveStudentCallout() {
  const settings = await getSiteSettings().catch(() => null);
  const onboarding = resolveOnboarding(settings);
  if (!onboarding.enabled) return null;

  return (
    <section id="join-mrsl" aria-labelledby="join-mrsl-heading" className="scroll-mt-24 pt-4">
      <Spotlight variant="card" className="rounded-2xl">
        <div className="glow-card bg-card relative isolate overflow-hidden rounded-2xl border p-6 sm:p-8">
          <span
            aria-hidden="true"
            className="from-primary/65 via-trace/45 pointer-events-none absolute inset-x-0 top-0 z-0 h-[2px] bg-gradient-to-r to-transparent"
          />
          <MaterialsWatermark className="text-primary/[0.05] pointer-events-none -bottom-8 -right-8 z-0 h-44 w-auto dark:text-sky-200/[0.045]" />

          <div className="relative z-10 grid gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-start">
            <div className="flex min-w-0 flex-col gap-5">
              <div className="flex flex-col gap-2">
                <span className="eyebrow inline-flex items-center gap-1.5">
                  <Compass className="size-3.5" aria-hidden="true" />
                  Prospective students
                </span>
                <h2
                  id="join-mrsl-heading"
                  className="font-display text-balance text-2xl font-semibold tracking-tight sm:text-3xl"
                >
                  {onboarding.heading}
                </h2>
                <p className="text-muted-foreground text-pretty text-sm leading-relaxed sm:text-[15px]">
                  {onboarding.summary}
                </p>
              </div>

              <ol className="flex flex-col gap-3">
                {onboarding.steps.map((step, idx) => (
                  <li key={idx} className="flex items-start gap-3 text-sm leading-relaxed">
                    <span className="num bg-primary/10 text-primary ring-primary/20 mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold ring-1">
                      {idx + 1}
                    </span>
                    <span className="text-foreground/90">{step}</span>
                  </li>
                ))}
              </ol>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button asChild className="press">
                  <Link href="/contact?topic=admission">
                    Apply / inquire about a thesis team <ArrowRight className="size-4" />
                  </Link>
                </Button>
                <Button variant="outline" asChild>
                  <Link href="/resources">
                    <Cpu className="size-4" /> Explore lab tools &amp; guides
                  </Link>
                </Button>
              </div>
            </div>

            <div className="bg-surface/70 flex min-w-0 flex-col gap-4 rounded-xl border p-5">
              <div className="flex items-center gap-2.5">
                <span className="bg-primary/10 text-primary grid size-8 shrink-0 place-items-center rounded-lg">
                  <BookOpenCheck className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-display text-base font-semibold leading-tight">
                    Helpful tools &amp; prerequisites
                  </h3>
                  <p className="text-muted-foreground text-xs">
                    Good to explore before meeting a supervisor
                  </p>
                </div>
              </div>

              <ul className="flex flex-wrap gap-2">
                {onboarding.prerequisites.map((tool) => (
                  <li
                    key={tool}
                    className="num border-border/80 bg-background/70 text-foreground/90 rounded-lg border px-3 py-1.5 text-xs font-medium"
                  >
                    {tool}
                  </li>
                ))}
              </ul>

              <p className="text-muted-foreground border-t pt-3 text-xs leading-relaxed">
                Already an accepted MRSL student?{" "}
                <Link href="/sign-up" className="text-primary font-medium hover:underline">
                  Create your portal account
                </Link>{" "}
                using your student ID and email so an admin can link your profile.
              </p>
            </div>
          </div>
        </div>
      </Spotlight>
    </section>
  );
}
