import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Cpu,
  FileCode2,
  FlaskConical,
  Server,
} from "lucide-react";

import type { ResourceLicenseType } from "@eee/schemas";

import { Reveal, RevealGroup, RevealItem } from "@/components/astryx/reveal";
import { Spotlight } from "@/components/astryx/spotlight";
import { MaterialsWatermark } from "@/components/eee/materials-watermark";
import { Container, PageHeader, SectionHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { RESOURCE_LICENSE_LABEL, resolveResources } from "@/features/site/resources-defaults";
import { getSiteSettings } from "@/features/site/site.repo";
import { buildPageMetadata } from "@/lib/seo";
import { cn } from "@/lib/utils";

export const metadata: Metadata = buildPageMetadata({
  title: "Facilities & Resources",
  description:
    "Simulation software stack, computational hardware, and shared lab templates & guides at the Materials Research and Simulation Lab (MRSL), Department of EEE, IIUC.",
  path: "/resources",
});
export const revalidate = 3600;

const LICENSE_TONE: Record<ResourceLicenseType, string> = {
  "open-source": "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  licensed: "border-primary/30 bg-primary/10 text-primary",
  academic: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
};

function safeHttpUrl(url: string | undefined): string | null {
  if (!url || !/^https?:\/\//i.test(url.trim())) return null;
  return url.trim();
}

export default async function ResourcesPage() {
  const settings = await getSiteSettings().catch(() => null);
  const { intro, software, hardware, guides } = resolveResources(settings);

  const summaryPills = [
    { href: "#software", icon: Cpu, label: "Simulation & software", count: software.length },
    { href: "#hardware", icon: Server, label: "Compute & hardware", count: hardware.length },
    { href: "#guides", icon: BookOpen, label: "Guides & templates", count: guides.length },
  ];

  return (
    <Container className="flex flex-col gap-16 py-10 sm:py-14">
      <div className="flex flex-col gap-6">
        <PageHeader
          eyebrow="Computational infrastructure"
          title="Facilities & resources"
          description={intro}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" asChild>
                <Link href="/research">
                  <FlaskConical className="size-3.5" /> Research areas
                </Link>
              </Button>
              <Button size="sm" asChild className="press">
                <Link href="/people/students#join-mrsl">
                  How to join <ArrowRight className="size-3.5" />
                </Link>
              </Button>
            </div>
          }
        />

        <nav aria-label="Resource sections" className="grid gap-3 sm:grid-cols-3">
          {summaryPills.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="bg-card hover:border-primary/40 hover:bg-primary/[0.03] group flex items-center justify-between gap-3 rounded-xl border px-4 py-3.5 transition-colors"
            >
              <span className="flex min-w-0 items-center gap-3">
                <span className="bg-primary/10 text-primary grid size-9 shrink-0 place-items-center rounded-lg">
                  <item.icon className="size-4" aria-hidden="true" />
                </span>
                <span className="group-hover:text-primary truncate text-sm font-medium transition-colors">
                  {item.label}
                </span>
              </span>
              <span className="num text-primary text-xl font-semibold">{item.count}</span>
            </a>
          ))}
        </nav>
      </div>

      {/* 1. Simulation & Software Stack */}
      <section
        id="software"
        aria-labelledby="software-heading"
        className="flex scroll-mt-24 flex-col gap-6"
      >
        <Reveal>
          <SectionHeader
            eyebrow="Software stack"
            title={<span id="software-heading">Simulation codes &amp; analysis tools</span>}
            description="Licensed, academic, and open-source software packages used across MRSL materials discovery, photovoltaic modelling, and semiconductor device studies."
          />
        </Reveal>
        <RevealGroup className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {software.map((item) => {
            const href = safeHttpUrl(item.url);
            return (
              <RevealItem key={item.name} className="h-full min-w-0">
                <Spotlight variant="card" className="h-full rounded-xl">
                  <article className="glow-card bg-card relative isolate flex h-full flex-col gap-3 overflow-hidden rounded-xl border p-5">
                    <span
                      aria-hidden="true"
                      className="from-primary/45 via-trace/35 pointer-events-none absolute inset-x-0 top-0 z-0 h-[2px] bg-gradient-to-r to-transparent"
                    />
                    <div className="relative z-10 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        {item.category ? (
                          <span className="text-muted-foreground text-[11px] font-semibold uppercase tracking-wider">
                            {item.category}
                          </span>
                        ) : null}
                        <h3 className="font-display mt-0.5 text-base font-semibold leading-snug">
                          {item.name}
                        </h3>
                      </div>
                      <span
                        className={cn(
                          "shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold",
                          LICENSE_TONE[item.license],
                        )}
                      >
                        {RESOURCE_LICENSE_LABEL[item.license]}
                      </span>
                    </div>
                    {item.description ? (
                      <p className="text-muted-foreground relative z-10 text-sm leading-relaxed">
                        {item.description}
                      </p>
                    ) : null}
                    {href ? (
                      <div className="relative z-10 mt-auto pt-2">
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-primary inline-flex items-center gap-1 text-xs font-medium hover:underline"
                        >
                          Official documentation{" "}
                          <ArrowUpRight className="size-3.5" aria-hidden="true" />
                        </a>
                      </div>
                    ) : null}
                  </article>
                </Spotlight>
              </RevealItem>
            );
          })}
        </RevealGroup>
      </section>

      {/* 2. Compute & Hardware */}
      <section
        id="hardware"
        aria-labelledby="hardware-heading"
        className="flex scroll-mt-24 flex-col gap-6"
      >
        <Reveal>
          <SectionHeader
            eyebrow="Hardware & compute"
            title={<span id="hardware-heading">Workstations &amp; cluster access</span>}
            description="Dedicated computational nodes at the Department of EEE alongside partner HPC allocations for large-scale simulations."
          />
        </Reveal>
        <RevealGroup className="grid gap-4 md:grid-cols-3">
          {hardware.map((node) => (
            <RevealItem key={node.name} className="h-full min-w-0">
              <Spotlight variant="card" className="h-full rounded-xl">
                <article className="glow-card bg-card relative isolate flex h-full flex-col gap-3.5 overflow-hidden rounded-xl border p-5 sm:p-6">
                  <MaterialsWatermark className="text-primary/[0.045] pointer-events-none -bottom-6 -right-6 z-0 h-28 w-auto dark:text-sky-200/[0.04]" />
                  <div className="relative z-10 flex items-start gap-3">
                    <span className="bg-primary/10 text-primary grid size-9 shrink-0 place-items-center rounded-lg">
                      <Server className="size-4" aria-hidden="true" />
                    </span>
                    <h3 className="font-display text-lg font-semibold leading-snug">{node.name}</h3>
                  </div>
                  {node.specs ? (
                    <p className="num bg-surface/80 border-border/70 text-foreground/90 relative z-10 rounded-lg border px-3 py-2 text-xs leading-relaxed">
                      {node.specs}
                    </p>
                  ) : null}
                  {node.role ? (
                    <p className="text-muted-foreground relative z-10 mt-auto text-sm leading-relaxed">
                      {node.role}
                    </p>
                  ) : null}
                </article>
              </Spotlight>
            </RevealItem>
          ))}
        </RevealGroup>
      </section>

      {/* 3. Shared Lab Guides & Templates */}
      <section
        id="guides"
        aria-labelledby="guides-heading"
        className="flex scroll-mt-24 flex-col gap-6"
      >
        <Reveal>
          <SectionHeader
            eyebrow="Lab handbook"
            title={<span id="guides-heading">Shared guides, templates &amp; scripts</span>}
            description="Standardized thesis templates, citation workflows, and plotting scripts that help students produce consistent, publication-ready work."
          />
        </Reveal>
        <RevealGroup className="grid gap-4 sm:grid-cols-2">
          {guides.map((guide) => {
            const href = safeHttpUrl(guide.url);
            return (
              <RevealItem key={guide.title} className="h-full min-w-0">
                <Spotlight variant="card" className="h-full rounded-xl">
                  <article className="glow-card bg-card relative isolate flex h-full flex-col gap-3 rounded-xl border p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="bg-accent text-accent-foreground mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg">
                          <FileCode2 className="size-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          {guide.category ? (
                            <span className="text-muted-foreground text-[11px] font-semibold uppercase tracking-wider">
                              {guide.category}
                            </span>
                          ) : null}
                          <h3 className="font-display text-base font-semibold leading-snug">
                            {guide.title}
                          </h3>
                        </div>
                      </div>
                    </div>
                    {guide.description ? (
                      <p className="text-muted-foreground text-sm leading-relaxed">
                        {guide.description}
                      </p>
                    ) : null}
                    <div className="mt-auto pt-1">
                      {href ? (
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-primary inline-flex items-center gap-1 text-xs font-medium hover:underline"
                        >
                          Open resource <ArrowUpRight className="size-3.5" aria-hidden="true" />
                        </a>
                      ) : (
                        <span className="text-muted-foreground bg-surface inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px]">
                          Shared with MRSL members via supervisors
                        </span>
                      )}
                    </div>
                  </article>
                </Spotlight>
              </RevealItem>
            );
          })}
        </RevealGroup>
      </section>

      {/* Bottom CTA for prospective students & external collaborators */}
      <Reveal>
        <section className="bg-surface relative isolate overflow-hidden rounded-2xl border px-6 py-10 sm:px-10">
          <MaterialsWatermark className="text-primary/[0.05] pointer-events-none -bottom-6 -right-6 z-0 h-40 w-auto dark:text-sky-200/[0.045]" />
          <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex max-w-2xl flex-col gap-1.5">
              <span className="eyebrow">Collaborate or join</span>
              <h2 className="font-display text-2xl font-semibold tracking-tight">
                Interested in computational collaboration or joining a thesis team?
              </h2>
              <p className="text-muted-foreground text-sm">
                External researchers can propose shared compute or co-authored studies; IIUC EEE
                students can review prerequisites and inquire about open thesis teams.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2.5">
              <Button asChild className="press">
                <Link href="/contact?topic=research">
                  Propose collaboration <ArrowRight className="size-4" />
                </Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href="/people/students#join-mrsl">Student onboarding</Link>
              </Button>
            </div>
          </div>
        </section>
      </Reveal>
    </Container>
  );
}
