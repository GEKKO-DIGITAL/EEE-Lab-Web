import { Suspense } from "react";
import { PAPER_TYPE_LABEL } from "@eee/schemas";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  FlaskConical,
  Globe2,
  Landmark,
} from "lucide-react";

import { JsonLd } from "@/components/shared/json-ld";
import { buildOrganizationJsonLd, buildWebSiteJsonLd } from "@/lib/seo";

import {
  advisorySeatOf,
  ALUMNI_SPOTLIGHT_LIMIT,
  EVENT_TYPE_LABEL,
  LAB_ROLE_LABEL,
  MENTOR_SPOTLIGHT_LIMIT,
  STUDENT_SPOTLIGHT_LIMIT,
  type PersonPublic,
} from "@eee/schemas";
import { isPublicRouteDisabled } from "@eee/rbac";

import { Reveal, RevealGroup, RevealItem } from "@/components/astryx/reveal";
import { Spotlight } from "@/components/astryx/spotlight";
import { LeaderCard } from "@/components/cards/leader-card";
import { NewsCard } from "@/components/cards/news-card";
import { PaperRow } from "@/components/cards/paper-row";
import { ResearchCard } from "@/components/cards/research-card";
import { HeroStatsDeck, type HeroStatItem } from "@/components/eee/hero-stats-deck";
import { LatticeCanvas } from "@/components/eee/lattice-canvas";
import { MaterialsWatermark } from "@/components/eee/materials-watermark";
import { MoleculeField } from "@/components/eee/molecule-field";
import { MediaCarousel } from "@/components/shared/media-carousel";
import { NewsTicker } from "@/components/shared/news-ticker";
import { PersonPhoto } from "@/components/shared/person-photo";
import { Container, SectionHeader } from "@/components/shared/page-header";
import { CardGridSkeleton, RowListSkeleton } from "@/components/shared/skeletons";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { AchievementItem } from "@/components/cards/achievement-item";
import { listFeaturedAchievements } from "@/features/achievements/achievements.repo";
import { listFeaturedEvents } from "@/features/events/events.repo";
import { listLandingGallerySlides } from "@/features/gallery/gallery.repo";
import { listNews, listPinnedNews } from "@/features/news/news.repo";
import { listFeaturedPapers, listRecentPapers } from "@/features/papers/papers.repo";
import {
  listAllAlumni,
  listLabStudents,
  listLeadership,
  listMentors,
} from "@/features/people/people.repo";
import { MentorSpotlightCarousel } from "@/features/people/components/mentor-spotlight-carousel";
import { listResearchAreas } from "@/features/research/research.repo";
import { getSiteSettings } from "@/features/site/site.repo";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export const revalidate = 600;

export default async function HomePage() {
  const settings = await getSiteSettings().catch(() => null);
  return (
    <div className="stream-in">
      <JsonLd data={buildOrganizationJsonLd(settings)} />
      <JsonLd data={buildWebSiteJsonLd(settings)} />
      <Hero />
      <Suspense fallback={<div className="bg-surface/60 h-[41px] border-b" aria-hidden="true" />}>
        <NewsTicker />
      </Suspense>
      <Container className="flex flex-col gap-20 py-16 sm:gap-24 sm:py-20 2xl:gap-28 2xl:py-24">
        <Suspense fallback={null}>
          <AboutSection />
        </Suspense>
        <Suspense fallback={<CardGridSkeleton count={4} cols="sm:grid-cols-2 lg:grid-cols-4" />}>
          <ResearchSection />
        </Suspense>
        <Suspense
          fallback={
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 3 }, (_, i) => (
                <div key={i} className="bg-card h-44 animate-pulse rounded-xl border p-5" />
              ))}
            </div>
          }
        >
          <HighlightsSection />
        </Suspense>
        <Suspense fallback={<RowListSkeleton count={5} />}>
          <PapersSection />
        </Suspense>
        <Suspense fallback={<RowListSkeleton count={3} />}>
          <AchievementsSection />
        </Suspense>
        <Suspense
          fallback={
            <div className="grid gap-4 md:grid-cols-2">
              {Array.from({ length: 2 }, (_, i) => (
                <div key={i} className="bg-card h-36 animate-pulse rounded-xl border p-5" />
              ))}
            </div>
          }
        >
          <LeadershipSection />
        </Suspense>
        <Suspense fallback={<CardGridSkeleton count={2} cols="lg:grid-cols-2" />}>
          <CommunitySection />
        </Suspense>
        <Suspense
          fallback={
            <div className="flex flex-col gap-16 sm:gap-20">
              <div className="grid gap-4 md:grid-cols-2">
                {Array.from({ length: 4 }, (_, i) => (
                  <div key={i} className="bg-card h-36 animate-pulse rounded-xl border p-5" />
                ))}
              </div>
              <CardGridSkeleton count={2} cols="lg:grid-cols-2" />
            </div>
          }
        >
          <UpdatesSection />
        </Suspense>
        <Suspense fallback={<CardGridSkeleton count={2} cols="lg:grid-cols-2" />}>
          <CollaborationSection />
        </Suspense>
        <JoinBand />
      </Container>
    </div>
  );
}

async function Hero() {
  const [settings, students, alumni] = await Promise.all([
    getSiteSettings(),
    listLabStudents(),
    listAllAlumni(),
  ]);
  const countries = new Set(alumni.map((a) => a.country?.trim()).filter(Boolean)).size;
  const stats: HeroStatItem[] = [
    { id: "students", label: "Running students", value: students.length, href: "/people/students" },
    { id: "alumni", label: "Alumni", value: alumni.length, href: "/people/alumni" },
    { id: "countries", label: "Countries reached", value: countries, href: "/people/alumni" },
  ];
  return (
    <section
      data-hero
      className="relative isolate overflow-hidden bg-[linear-gradient(135deg,#0a1f6b,#12308f_55%,#1d5fc0)] text-white dark:bg-[linear-gradient(135deg,#050b22,#0a1a4f_55%,#11367a)]"
    >
      <LatticeCanvas />
      <Container className="relative grid items-end gap-12 py-20 sm:py-28 lg:grid-cols-[1.4fr_1fr] lg:py-32 2xl:py-40">
        <div className="flex max-w-3xl flex-col gap-6 2xl:max-w-4xl">
          <span className="animate-rise text-xs font-semibold uppercase tracking-[0.16em] text-sky-200">
            {siteConfig.department} · {siteConfig.institution}
          </span>
          <h1 className="animate-rise text-balance text-4xl font-semibold leading-[1.08] [animation-delay:90ms] sm:text-5xl lg:text-6xl 2xl:text-7xl">
            {settings?.heroTitle ?? "Materials Research and Simulation Lab"}
          </h1>
          <p className="animate-rise max-w-2xl text-pretty text-lg text-sky-50/90 [animation-delay:180ms] sm:text-xl">
            {settings?.heroSubtitle ??
              "A research group of the Department of EEE at IIUC, directed by Dr. Md. Zahid Hasan and Md. Rasheduzzaman, where students study and simulate materials from thesis project to graduate school."}
          </p>
          <div className="animate-rise flex flex-wrap gap-3 pt-2 [animation-delay:260ms]">
            <Button size="lg" asChild className="press bg-white text-[#0a1f6b] hover:bg-sky-50">
              <Link href="/research">
                Explore research <ArrowRight className="size-4" />
              </Link>
            </Button>
            <Button
              size="lg"
              variant="outline"
              asChild
              className="press border-white/40 bg-transparent text-white hover:bg-white/10 hover:text-white"
            >
              <Link href="/people/students">Meet the team</Link>
            </Button>
          </div>
        </div>
        <HeroStatsDeck items={stats} />
      </Container>
    </section>
  );
}

/** "About the lab": text, year and tools from Site settings. Hidden until an admin writes it. */
async function AboutSection() {
  const settings = await getSiteSettings();
  const about = settings?.about;
  if (!about?.body?.trim()) return null;
  const paragraphs = about.body
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const [lead, ...rest] = paragraphs;

  return (
    <section className="grid gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-stretch lg:gap-10">
      <div className="reveal flex min-w-0 flex-col justify-between gap-6">
        <div className="flex flex-col gap-5">
          <span className="eyebrow">About the lab</span>
          <h2 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
            {about.title || "Materials Research and Simulation Lab"}
          </h2>
          {lead ? (
            <p className="text-foreground/90 text-pretty text-base leading-relaxed sm:text-[17px]">
              {lead}
            </p>
          ) : null}
          {rest.length > 0 ? (
            <div className="text-muted-foreground border-primary/25 flex flex-col gap-3.5 text-pretty border-l-2 pl-4 text-[15px] leading-relaxed">
              {rest.map((para, i) => (
                <p key={i}>{para}</p>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      <Spotlight variant="card" className="h-full rounded-xl">
        <Reveal
          delay={0.08}
          className="glow-card bg-card relative isolate flex h-full min-w-0 flex-col gap-6 overflow-hidden rounded-xl border p-6 sm:p-7"
        >
          <span
            aria-hidden="true"
            className="from-primary/50 via-trace/35 pointer-events-none absolute inset-x-0 top-0 z-0 h-[2px] bg-gradient-to-r to-transparent"
          />
          <MaterialsWatermark className="text-primary/[0.05] pointer-events-none -bottom-6 -right-8 z-0 h-36 w-auto dark:text-sky-200/[0.045]" />

          <div className="relative z-10 flex flex-wrap items-start justify-between gap-4 border-b pb-5">
            <div className="flex min-w-0 items-center gap-3">
              <span className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-lg">
                <FlaskConical className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="font-display text-base font-semibold leading-tight">
                  {settings?.shortName || siteConfig.shortName} · Lab Profile
                </p>
                <p className="text-muted-foreground mt-0.5 text-xs">
                  {settings?.tagline || siteConfig.tagline}
                </p>
              </div>
            </div>
            {about.established ? (
              <div className="bg-primary/10 text-primary inline-flex items-baseline gap-1.5 rounded-full px-3 py-1">
                <span className="text-[11px] font-medium uppercase tracking-wider opacity-80">
                  Est.
                </span>
                <span className="num text-sm font-semibold">{about.established}</span>
              </div>
            ) : null}
          </div>

          {about.tools.length ? (
            <div className="relative z-10 flex flex-col gap-3">
              <span className="text-muted-foreground text-[11px] font-semibold uppercase tracking-[0.14em]">
                Methods &amp; tools
              </span>
              <ul className="flex flex-wrap gap-2">
                {about.tools.map((t) => (
                  <li
                    key={t}
                    className="num border-border/80 bg-background/60 text-foreground/90 hover:border-primary/40 hover:bg-primary/[0.06] rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors"
                  >
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="relative z-10 mt-auto flex flex-wrap items-center gap-x-5 gap-y-2 border-t pt-4">
            <MoreLink href="/research">Research areas</MoreLink>
            <MoreLink href="/leadership">Leadership</MoreLink>
            <MoreLink href="/contact">Contact the lab</MoreLink>
          </div>
        </Reveal>
      </Spotlight>
    </section>
  );
}

/** Papers an admin marked "featured". Hidden when there are none. */
async function HighlightsSection() {
  const papers = await listFeaturedPapers(3);
  if (papers.length === 0) return null;
  return (
    <section className="flex flex-col gap-8">
      <SectionHeader
        eyebrow="Highlights"
        title="Selected work from the lab"
        action={<MoreLink href="/papers">All publications</MoreLink>}
      />
      <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {papers.map((p) => (
          <li key={p.id}>
            <Link
              href={`/papers/${p.id}`}
              className="reveal glow-card bg-card hover:border-foreground/20 ease-out-quart group flex h-full flex-col gap-3 rounded-xl border p-5 transition-[translate,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:shadow-md"
            >
              <span className="flex items-center gap-2 text-xs">
                <span className="bg-primary/10 text-primary rounded-full px-2 py-0.5 font-semibold">
                  {PAPER_TYPE_LABEL[p.type]}
                </span>
                <span className="num text-muted-foreground">{p.year}</span>
              </span>
              <span className="font-display group-hover:text-primary text-[17px] font-semibold leading-snug">
                {p.title}
              </span>
              {p.venue ? (
                <span className="text-muted-foreground text-sm italic">{p.venue}</span>
              ) : null}
              <span className="text-muted-foreground mt-auto line-clamp-2 pt-2 text-xs">
                {p.authorNames.slice(0, 4).join(", ")}
                {p.authorNames.length > 4 ? " et al." : ""}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Achievements an admin marked "feature on landing page". Hidden when none or the section is off. */
async function AchievementsSection() {
  if (isPublicRouteDisabled("/achievements")) return null;
  const items = await listFeaturedAchievements(3);
  if (items.length === 0) return null;
  return (
    <section className="flex flex-col gap-8">
      <SectionHeader
        eyebrow="Recognition"
        title="Recent achievements"
        action={<MoreLink href="/achievements">All achievements</MoreLink>}
      />
      <ul className="divide-y rounded-xl border px-4 sm:px-5">
        {items.map((item) => (
          <AchievementItem key={item.id} item={item} />
        ))}
      </ul>
    </section>
  );
}

/**
 * Time-sensitive lab updates:
 * 1. Latest news in a full-width 2×2 grid
 * 2. Featured events and Gallery ("Life in the lab") in a 1:1 two-column grid below News
 *    (keeping the 1:1 column width even when Gallery is absent).
 */
async function UpdatesSection() {
  const showEvents = !isPublicRouteDisabled("/events");
  const showGallery = !isPublicRouteDisabled("/gallery");
  const [pinned, latest, events, slides] = await Promise.all([
    listPinnedNews(null, 1),
    listNews({ role: null, limit: 4 }),
    showEvents ? listFeaturedEvents(6) : Promise.resolve([]),
    showGallery ? listLandingGallerySlides({ slideLimit: 18 }) : Promise.resolve([]),
  ]);
  const newsItems = [
    ...pinned,
    ...latest.items.filter((n) => !pinned.some((p) => p.id === n.id)),
  ].slice(0, 4);

  if (newsItems.length === 0 && events.length === 0 && slides.length === 0) return null;

  const hasNews = newsItems.length > 0;
  const hasEvents = events.length > 0;
  const hasGallery = slides.length > 0;

  return (
    <div className="flex flex-col gap-16 sm:gap-20">
      {hasNews ? (
        <Reveal as="section" className="flex min-w-0 flex-col gap-6">
          <SectionHeader
            eyebrow="News"
            title="Latest from the lab"
            action={<MoreLink href="/news">All news</MoreLink>}
          />
          <div className="grid gap-4 md:grid-cols-2">
            {newsItems.map((n) => (
              <NewsCard key={n.id} item={n} compact />
            ))}
          </div>
        </Reveal>
      ) : null}

      {hasEvents || hasGallery ? (
        <div className="grid items-start gap-8 lg:grid-cols-2 lg:gap-10">
          {hasEvents ? (
            <section className="flex min-w-0 flex-col gap-5">
              <SectionHeader
                eyebrow="Events"
                title="Featured events"
                action={<MoreLink href="/events">All events</MoreLink>}
              />
              <MediaCarousel
                label="Featured events"
                mediaClassName="aspect-[16/9] max-h-64 sm:max-h-72"
                items={events.map((e) => ({
                  id: e.id,
                  href: `/events/${e.slug}`,
                  title: e.title,
                  imageUrl: e.coverUrl,
                  meta: `${EVENT_TYPE_LABEL[e.type]} · ${formatDate(e.startAt)}`,
                  summary: e.summary,
                  badge: e.featured ? "Featured" : null,
                }))}
              />
            </section>
          ) : null}

          {hasGallery ? (
            <section className="flex min-w-0 flex-col gap-5">
              <SectionHeader
                eyebrow="Gallery"
                title="Life in the lab"
                action={<MoreLink href="/gallery">All albums</MoreLink>}
              />
              <MediaCarousel
                label="Gallery photos"
                variant="photo"
                mediaClassName="aspect-[16/10] max-h-72 sm:max-h-80"
                items={slides.map((s) => ({
                  id: s.id,
                  href: `/gallery/${s.albumSlug}`,
                  title: s.albumTitle,
                  imageUrl: s.url,
                  meta: "Album",
                  summary: s.caption,
                }))}
              />
            </section>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function hostLabelOf(url: string | undefined): string | null {
  if (!url || !/^https?:\/\//i.test(url)) return null;
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return null;
  }
}

/**
 * Research collaboration, in two parts: national and international. The lab's charter commits it
 * to both, so the section always shows; each side lists the collaborators an admin has entered
 * in Site settings, or invites new ones while it is empty.
 */
async function CollaborationSection() {
  const settings = await getSiteSettings();
  const partners = settings?.partners ?? [];
  const sides = [
    {
      scope: "national" as const,
      icon: Landmark,
      title: "National collaboration",
      note: "Universities, research institutes and laboratories in Bangladesh.",
    },
    {
      scope: "international" as const,
      icon: Globe2,
      title: "International collaboration",
      note: "Universities, laboratories and researchers abroad, many of them hosts of our alumni.",
    },
  ].map((side) => ({
    ...side,
    items: partners.filter((p) => (p.scope ?? "international") === side.scope),
  }));

  const nationalCount = sides[0]!.items.length;
  const internationalCount = sides[1]!.items.length;
  const gridColsClass =
    internationalCount >= Math.max(5, nationalCount * 2)
      ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.65fr)]"
      : nationalCount >= Math.max(5, internationalCount * 2)
        ? "lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]"
        : "lg:grid-cols-2";

  return (
    <section className="flex flex-col gap-8">
      <Reveal>
        <SectionHeader
          eyebrow="Collaboration"
          title="Research partners at home and abroad"
          description="MRSL encourages national and international research collaborations with universities, research institutions, laboratories and individual researchers."
          action={<MoreLink href="/contact?topic=research">Propose a collaboration</MoreLink>}
        />
      </Reveal>
      <div className={`grid gap-5 ${gridColsClass}`}>
        {sides.map((side, i) => {
          const useTwoColGrid = side.items.length >= 5;
          return (
            <Spotlight key={side.scope} variant="card" className="h-full rounded-xl">
              <Reveal
                delay={i * 0.08}
                className="glow-card bg-card relative isolate flex h-full min-w-0 flex-col gap-5 overflow-hidden rounded-xl border p-5 sm:p-6"
              >
                <span
                  aria-hidden="true"
                  className="from-primary/45 via-trace/35 pointer-events-none absolute inset-x-0 top-0 z-0 h-[2px] bg-gradient-to-r to-transparent"
                />
                <MaterialsWatermark className="text-primary/[0.045] pointer-events-none -bottom-6 -right-8 z-0 h-32 w-auto dark:text-sky-200/[0.04]" />

                <div className="relative z-10 flex items-start gap-3.5">
                  <span className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-lg">
                    <side.icon className="size-5" aria-hidden="true" />
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <h3 className="font-display text-xl font-semibold leading-tight">
                      {side.title}
                    </h3>
                    <p className="text-muted-foreground text-sm">{side.note}</p>
                  </div>
                  {side.items.length ? (
                    <span className="font-display text-primary shrink-0 text-3xl font-semibold leading-none sm:text-4xl">
                      {side.items.length}
                    </span>
                  ) : null}
                </div>

                {side.items.length ? (
                  <ul
                    className={
                      useTwoColGrid
                        ? "relative z-10 grid gap-2.5 sm:grid-cols-2"
                        : "relative z-10 flex flex-col gap-2.5"
                    }
                  >
                    {side.items.map((p) => {
                      const safeUrl = p.url && /^https?:\/\//i.test(p.url) ? p.url : null;
                      const host = hostLabelOf(p.url);
                      const inner = (
                        <>
                          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <span className="group-hover:text-primary line-clamp-2 text-sm font-medium leading-snug transition-colors">
                              {p.name}
                            </span>
                            {host ? (
                              <span className="text-muted-foreground truncate text-[11px]">
                                {host}
                              </span>
                            ) : null}
                          </span>
                          {safeUrl ? (
                            <ArrowUpRight
                              className="text-muted-foreground group-hover:text-primary mt-0.5 size-4 shrink-0 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                              aria-hidden="true"
                            />
                          ) : null}
                        </>
                      );
                      return (
                        <li key={`${p.scope ?? "intl"}-${p.name}`} className="min-w-0">
                          {safeUrl ? (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="border-border/75 bg-background/50 hover:border-primary/40 hover:bg-primary/[0.04] group flex h-full items-start justify-between gap-2.5 rounded-lg border px-3.5 py-2.5 transition-colors"
                            >
                              {inner}
                            </a>
                          ) : (
                            <div className="border-border/75 bg-background/50 flex h-full items-start justify-between gap-2.5 rounded-lg border px-3.5 py-2.5">
                              {inner}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-muted-foreground bg-surface relative z-10 rounded-lg border border-dashed px-4 py-3 text-sm">
                    Open to new partners. Write to the lab to start a joint project, student
                    exchange or shared computing work.
                  </p>
                )}

                <div className="relative z-10 mt-auto flex items-center justify-between gap-3 border-t pt-4 text-xs">
                  <span className="text-muted-foreground">
                    {side.scope === "national"
                      ? "Joint research, seminars & shared facilities"
                      : "Co-authored publications & graduate pathways"}
                  </span>
                  <MoreLink href="/contact?topic=research">Partner with us</MoreLink>
                </div>
              </Reveal>
            </Spotlight>
          );
        })}
      </div>
    </section>
  );
}

async function LeadershipSection() {
  const [board, directors] = await Promise.all([
    listLeadership("advisory"),
    listLeadership("joint-director"),
  ]);
  if (board.length === 0 && directors.length === 0) return null;
  return (
    <section className="flex flex-col gap-8">
      <Reveal>
        <SectionHeader
          eyebrow="Leadership"
          title="Guided by university leadership, directed by two Joint Directors"
          description="An Advisory Board of university leadership guides MRSL's strategic direction, while two Joint Directors lead day-to-day research and thesis supervision."
          action={<MoreLink href="/leadership">Full leadership &amp; structure</MoreLink>}
        />
      </Reveal>
      {board.length > 0 ? (
        <div className="flex flex-col gap-3">
          <h3 className="text-muted-foreground text-xs font-semibold uppercase tracking-wider">
            Advisory Board
          </h3>
          <RevealGroup className="grid w-full gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {board.map((member, i) => {
              const seat = advisorySeatOf(member.designation, i);
              return (
                <RevealItem key={member.id} className="h-full min-w-0">
                  <LeaderCard
                    person={member}
                    size="md"
                    seat={seat}
                    clampMessage
                    className={seat === "Chairman" ? "border-primary/35 shadow-sm" : undefined}
                  />
                </RevealItem>
              );
            })}
          </RevealGroup>
        </div>
      ) : null}
      {directors.length > 0 ? (
        <div className="flex flex-col gap-3">
          <h3 className="text-muted-foreground text-xs font-semibold uppercase tracking-wider">
            Executive Leadership · Joint Directors
          </h3>
          <RevealGroup className="grid w-full gap-4 md:grid-cols-2">
            {directors.map((d) => (
              <RevealItem key={d.id} className="h-full min-w-0">
                <LeaderCard person={d} size="lg" clampMessage />
              </RevealItem>
            ))}
          </RevealGroup>
        </div>
      ) : null}
    </section>
  );
}

async function ResearchSection() {
  const areas = await listResearchAreas();
  if (areas.length === 0) return null;
  const gridCols =
    areas.length <= 2
      ? "sm:grid-cols-2"
      : areas.length === 3
        ? "sm:grid-cols-2 lg:grid-cols-3"
        : areas.length === 4
          ? "sm:grid-cols-2 lg:grid-cols-4"
          : "sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6";
  return (
    <section className="flex flex-col gap-8">
      <Reveal>
        <SectionHeader
          eyebrow="Research"
          title="What we work on"
          description="Thesis teams in the lab work within these areas under the supervision of the Joint Directors."
          action={<MoreLink href="/research">All research areas</MoreLink>}
        />
      </Reveal>
      <RevealGroup className={cn("grid gap-4", gridCols)}>
        {areas.map((a) => (
          <RevealItem key={a.id} className="h-full">
            <Spotlight className="h-full rounded-xl">
              <ResearchCard area={a} className="h-full" />
            </Spotlight>
          </RevealItem>
        ))}
      </RevealGroup>
    </section>
  );
}

function pickHighlightedStudents(
  students: PersonPublic[],
  limit = STUDENT_SPOTLIGHT_LIMIT,
): PersonPublic[] {
  return [...students]
    .sort((a, b) => {
      if (Boolean(a.featured) !== Boolean(b.featured)) return a.featured ? -1 : 1;
      if (a.featured && b.featured) {
        const fa = a.featuredAt ?? "";
        const fb = b.featuredAt ?? "";
        if (fa !== fb) return fb.localeCompare(fa);
      }
      const aLead = a.labRole === "student-group-leader" ? 1 : 0;
      const bLead = b.labRole === "student-group-leader" ? 1 : 0;
      if (aLead !== bLead) return bLead - aLead;
      if (a.paperCount !== b.paperCount) return b.paperCount - a.paperCount;
      if (Boolean(a.photoPath) !== Boolean(b.photoPath)) return a.photoPath ? -1 : 1;
      const aBatch = Number(a.batch) || 0;
      const bBatch = Number(b.batch) || 0;
      if (aBatch !== bBatch) return bBatch - aBatch;
      return a.fullName.localeCompare(b.fullName);
    })
    .slice(0, limit);
}

function pickHighlightedAlumni(
  alumni: PersonPublic[],
  limit = ALUMNI_SPOTLIGHT_LIMIT,
): PersonPublic[] {
  return [...alumni]
    .sort((a, b) => {
      if (Boolean(a.featured) !== Boolean(b.featured)) return a.featured ? -1 : 1;
      if (a.featured && b.featured) {
        const fa = a.featuredAt ?? "";
        const fb = b.featuredAt ?? "";
        if (fa !== fb) return fb.localeCompare(fa);
      }
      const aRich = (a.country ? 2 : 0) + (a.currentPosition || a.currentOrganization ? 1 : 0);
      const bRich = (b.country ? 2 : 0) + (b.currentPosition || b.currentOrganization ? 1 : 0);
      if (aRich !== bRich) return bRich - aRich;
      if (Boolean(a.photoPath) !== Boolean(b.photoPath)) return a.photoPath ? -1 : 1;
      if ((a.graduationYear ?? 0) !== (b.graduationYear ?? 0)) {
        return (b.graduationYear ?? 0) - (a.graduationYear ?? 0);
      }
      return a.fullName.localeCompare(b.fullName);
    })
    .slice(0, limit);
}

async function CommunitySection() {
  const [students, alumni, mentors, directors] = await Promise.all([
    listLabStudents(),
    listAllAlumni(),
    listMentors(),
    listLeadership("joint-director"),
  ]);
  const latestBatches = [...new Set(students.map((s) => s.batch).filter(Boolean))]
    .sort((a, b) => Number(b) - Number(a))
    .slice(0, 4);
  const byCountry = new Map<string, number>();
  for (const a of alumni) {
    const c = a.country?.trim();
    if (!c) continue;
    byCountry.set(c, (byCountry.get(c) ?? 0) + 1);
  }
  const topCountries = [...byCountry.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const bySupervisor = directors
    .map((d) => ({
      person: d,
      count: students.filter(
        (s) =>
          s.supervisorPersonId === d.id ||
          (Boolean(s.supervisorKey) && s.supervisorKey === d.supervisorKey),
      ).length,
    }))
    .filter((g) => g.count > 0);
  const highlightedStudents = pickHighlightedStudents(students, STUDENT_SPOTLIGHT_LIMIT);
  const highlightedAlumni = pickHighlightedAlumni(alumni, ALUMNI_SPOTLIGHT_LIMIT);
  const highlightedMentors = pickHighlightedAlumni(mentors, MENTOR_SPOTLIGHT_LIMIT);

  return (
    <section className="flex flex-col gap-8">
      <Reveal>
        <SectionHeader
          eyebrow="People"
          title="Students today, researchers tomorrow"
          description="Lab members work in thesis teams under our supervisors, publish in peer-reviewed venues, and continue to graduate programmes and industry worldwide."
        />
      </Reveal>
      <div className="grid gap-4 lg:grid-cols-2">
        <Spotlight variant="card" className="h-full rounded-xl">
          <Reveal className="glow-card bg-card relative isolate flex h-full min-w-0 flex-col gap-5 overflow-hidden rounded-xl border p-5 sm:p-6">
            <span
              aria-hidden="true"
              className="from-primary/45 via-trace/35 pointer-events-none absolute inset-x-0 top-0 z-0 h-[2px] bg-gradient-to-r to-transparent"
            />
            <MaterialsWatermark className="text-primary/[0.05] pointer-events-none -bottom-6 -right-8 z-0 h-32 w-auto dark:text-sky-200/[0.045]" />
            <div className="relative z-10 flex min-w-0 items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-1">
                <h3 className="font-display text-xl font-semibold">Running students</h3>
                <p className="text-muted-foreground text-pretty text-sm">
                  Active researchers across thesis teams, newest batches first.
                </p>
              </div>
              <span className="font-display text-primary shrink-0 text-3xl font-semibold leading-none sm:text-4xl">
                {students.length}
              </span>
            </div>

            {latestBatches.length ? (
              <div className="relative z-10 flex flex-wrap items-center gap-2">
                <span className="text-muted-foreground text-xs uppercase tracking-wider">
                  Batches
                </span>
                {latestBatches.map((b) => (
                  <span
                    key={b}
                    className="num rounded-full border px-2.5 py-0.5 text-xs font-medium"
                  >
                    {b}
                  </span>
                ))}
              </div>
            ) : null}

            {bySupervisor.length ? (
              <ul className="relative z-10 flex min-w-0 flex-col gap-2.5">
                {bySupervisor.map(({ person, count }) => (
                  <li key={person.id} className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                    <span className="relative block aspect-[4/5] w-8 shrink-0">
                      <PersonPhoto person={person} fill rounded="rounded-md" sizes="32px" />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-1 overflow-hidden">
                      <span className="flex min-w-0 items-baseline justify-between gap-2 text-xs sm:text-sm">
                        <Link
                          href={`/people/${person.slug}`}
                          className="min-w-0 truncate font-medium hover:underline"
                        >
                          {person.fullName}
                        </Link>
                        <span
                          className="num text-muted-foreground shrink-0 whitespace-nowrap text-xs"
                          title={`${count} students`}
                        >
                          {count}
                          <span className="hidden sm:inline"> students</span>
                        </span>
                      </span>
                      <span className="bg-surface-2 h-1.5 overflow-hidden rounded-full">
                        <span
                          className="bar-grow bg-primary block h-full rounded-full"
                          style={{ width: `${(count / Math.max(1, students.length)) * 100}%` }}
                        />
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}

            {highlightedStudents.length ? (
              <div className="relative z-10 flex flex-col gap-2">
                <span className="text-muted-foreground text-[11px] font-semibold uppercase tracking-wider">
                  Student spotlight
                </span>
                <ul className="flex flex-col divide-y">
                  {highlightedStudents.map((s) => {
                    const meta = [
                      s.labRole ? LAB_ROLE_LABEL[s.labRole] : null,
                      s.batch ? `Batch ${s.batch}` : null,
                      s.paperCount > 0
                        ? `${s.paperCount} ${s.paperCount === 1 ? "paper" : "papers"}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ");
                    return (
                      <li key={s.id} className="py-2 first:pt-1 last:pb-1">
                        <Link
                          href={`/people/${s.slug}`}
                          className="hover:bg-accent/50 group -mx-2 flex min-w-0 items-center gap-3 rounded-lg px-2 py-1.5 transition-colors"
                        >
                          <span className="relative block aspect-[4/5] w-9 shrink-0 overflow-hidden rounded-md">
                            <PersonPhoto
                              person={s}
                              fill
                              rounded="rounded-md"
                              sizes="36px"
                              className="ring-border ring-1"
                            />
                          </span>
                          <span className="flex min-w-0 flex-1 flex-col">
                            <span className="group-hover:text-primary truncate text-sm font-medium leading-snug">
                              {s.fullName}
                            </span>
                            {meta || s.headline ? (
                              <span className="text-muted-foreground truncate text-xs">
                                {meta || s.headline}
                              </span>
                            ) : null}
                          </span>
                          <ChevronRight className="text-muted-foreground/60 group-hover:text-primary size-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}

            <div className="relative z-10 mt-auto pt-1">
              <MoreLink href="/people/students">See all students</MoreLink>
            </div>
          </Reveal>
        </Spotlight>

        <Spotlight variant="card" className="h-full rounded-xl">
          <Reveal
            delay={0.08}
            className="glow-card bg-card relative isolate flex h-full min-w-0 flex-col gap-5 overflow-hidden rounded-xl border p-5 sm:p-6"
          >
            <span
              aria-hidden="true"
              className="from-primary/45 via-trace/35 pointer-events-none absolute inset-x-0 top-0 z-0 h-[2px] bg-gradient-to-r to-transparent"
            />
            <MaterialsWatermark className="text-primary/[0.05] pointer-events-none -bottom-6 -right-8 z-0 h-32 w-auto dark:text-sky-200/[0.045]" />
            <div className="relative z-10 flex items-start justify-between gap-4">
              <div className="flex flex-col gap-1">
                <h3 className="font-display text-xl font-semibold">Alumni network</h3>
                <p className="text-muted-foreground text-sm">
                  {byCountry.size > 0
                    ? `Graduates continuing across ${byCountry.size} ${byCountry.size === 1 ? "country" : "countries"} in research and industry.`
                    : "Graduates continuing in graduate programmes and industry."}
                </p>
              </div>
              <span className="font-display text-primary shrink-0 text-3xl font-semibold leading-none sm:text-4xl">
                {alumni.length}
              </span>
            </div>

            {topCountries.length ? (
              <ul className="relative z-10 flex flex-wrap gap-2">
                {topCountries.map(([c, n]) => (
                  <li
                    key={c}
                    className="bg-accent text-accent-foreground rounded-full px-3 py-1 text-xs font-medium sm:text-sm"
                  >
                    <span aria-hidden="true">{flagOf(c)}</span> {c}{" "}
                    <span className="num opacity-70">{n}</span>
                  </li>
                ))}
              </ul>
            ) : null}

            {highlightedAlumni.length ? (
              <div className="relative z-10 flex flex-col gap-2">
                <span className="text-muted-foreground text-[11px] font-semibold uppercase tracking-wider">
                  Alumni spotlight
                </span>
                <ul className="flex flex-col divide-y">
                  {highlightedAlumni.map((a) => {
                    const roleLine = [a.currentPosition, a.currentOrganization]
                      .filter(Boolean)
                      .join(" · ");
                    return (
                      <li key={a.id} className="py-2 first:pt-1 last:pb-1">
                        <Link
                          href={`/people/${a.slug}`}
                          className="hover:bg-accent/50 group -mx-2 flex min-w-0 items-center gap-3 rounded-lg px-2 py-1.5 transition-colors"
                        >
                          <span className="relative block aspect-[4/5] w-9 shrink-0 overflow-hidden rounded-md">
                            <PersonPhoto
                              person={a}
                              fill
                              rounded="rounded-md"
                              sizes="36px"
                              className="ring-border ring-1"
                            />
                          </span>
                          <span className="flex min-w-0 flex-1 flex-col">
                            <span className="group-hover:text-primary truncate text-sm font-medium leading-snug">
                              {a.fullName}
                            </span>
                            {roleLine || a.country ? (
                              <span className="text-muted-foreground truncate text-xs">
                                {roleLine || a.country}
                              </span>
                            ) : null}
                          </span>
                          {a.country ? (
                            <span
                              className="bg-muted text-muted-foreground hidden shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] sm:inline-flex"
                              title={a.country}
                            >
                              <span aria-hidden="true">{flagOf(a.country)}</span>
                              {a.country}
                            </span>
                          ) : null}
                          <ChevronRight className="text-muted-foreground/60 group-hover:text-primary size-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}

            <div className="relative z-10 mt-auto pt-1">
              <MoreLink href="/people/alumni">Where alumni went</MoreLink>
            </div>
          </Reveal>
        </Spotlight>

        {mentors.length > 0 ? (
          <Spotlight variant="card" className="h-full rounded-xl">
            <Reveal
              delay={0.14}
              className="glow-card bg-card relative isolate flex h-full min-w-0 flex-col gap-5 overflow-hidden rounded-xl border p-5 sm:p-6"
            >
              <span
                aria-hidden="true"
                className="from-primary/45 via-trace/35 pointer-events-none absolute inset-x-0 top-0 z-0 h-[2px] bg-gradient-to-r to-transparent"
              />
              <MaterialsWatermark className="text-primary/[0.05] pointer-events-none -bottom-6 -right-8 z-0 h-32 w-auto dark:text-sky-200/[0.045]" />
              <div className="relative z-10 flex items-start justify-between gap-4">
                <div className="flex flex-col gap-1">
                  <h3 className="font-display text-xl font-semibold">Mentors</h3>
                  <p className="text-muted-foreground text-sm">
                    Senior alumni guiding MRSL researchers in thesis work, publications and graduate
                    study.
                  </p>
                </div>
                <span className="font-display text-primary shrink-0 text-3xl font-semibold leading-none sm:text-4xl">
                  {mentors.length}
                </span>
              </div>

              <div className="relative z-10">
                <MentorSpotlightCarousel mentors={highlightedMentors} />
              </div>

              <div className="relative z-10 mt-auto pt-1">
                <MoreLink href="/people/mentors">Meet all mentors</MoreLink>
              </div>
            </Reveal>
          </Spotlight>
        ) : null}
      </div>
    </section>
  );
}

async function PapersSection() {
  const papers = await listRecentPapers(6);
  if (papers.length === 0) return null;
  return (
    <Reveal as="section" className="flex flex-col gap-6">
      <SectionHeader
        eyebrow="Publications"
        title="Recent papers"
        action={<MoreLink href="/papers">All publications</MoreLink>}
      />
      <div className="bg-card rounded-xl border px-4">
        {papers.map((p) => (
          <PaperRow key={p.id} paper={p} />
        ))}
      </div>
    </Reveal>
  );
}

function JoinBand() {
  return (
    <Reveal>
      <section className="bg-surface relative isolate overflow-hidden rounded-2xl border px-6 py-12 sm:px-12 sm:py-16 2xl:px-20 2xl:py-20">
        <MoleculeField className="text-primary/15 absolute -right-6 top-1/2 -z-10 hidden h-[140%] -translate-y-1/2 lg:block" />
        <div className="flex max-w-xl flex-col gap-5">
          <span className="eyebrow">Member portal</span>
          <h2 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
            A lab member? Claim your profile.
          </h2>
          <p className="text-muted-foreground text-pretty">
            Students and alumni sign in with the email the lab has on file, then keep their own
            profile, research interests and links up to date. An admin confirms each account.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild className="press">
              <Link href="/sign-up">
                Create an account <ArrowRight className="size-4" />
              </Link>
            </Button>
            <Button variant="ghost" asChild>
              <Link href="/sign-in">I already have one</Link>
            </Button>
          </div>
        </div>
      </section>
    </Reveal>
  );
}

const COUNTRY_CODES: Record<string, string> = {
  Japan: "JP",
  Australia: "AU",
  Italy: "IT",
  USA: "US",
  "United States": "US",
  Canada: "CA",
  China: "CN",
  Germany: "DE",
  "South Korea": "KR",
  Korea: "KR",
  Malaysia: "MY",
  UK: "GB",
  "United Kingdom": "GB",
  Sweden: "SE",
  Finland: "FI",
  Taiwan: "TW",
  Singapore: "SG",
  Saudi: "SA",
  "Saudi Arabia": "SA",
  Turkey: "TR",
  France: "FR",
  Netherlands: "NL",
  Bangladesh: "BD",
  India: "IN",
  "New Zealand": "NZ",
  Belgium: "BE",
  Spain: "ES",
};

/** Flag emoji for a country name we know; empty otherwise. */
function flagOf(country: string): string {
  const code = COUNTRY_CODES[country];
  return code ? String.fromCodePoint(...[...code].map((ch) => 0x1f1a5 + ch.charCodeAt(0))) : "";
}

function MoreLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="text-primary group inline-flex items-center gap-1 text-sm font-medium hover:underline"
    >
      {children}
      <ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}
