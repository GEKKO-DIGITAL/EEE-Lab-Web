import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, ChevronRight } from "lucide-react";

import { BorderBeam } from "@/components/astryx/border-beam";
import { FlipWords } from "@/components/astryx/flip-words";
import { Marquee } from "@/components/astryx/marquee";
import { Parallax } from "@/components/astryx/parallax";
import { Reveal, RevealGroup, RevealItem } from "@/components/astryx/reveal";
import { Spotlight } from "@/components/astryx/spotlight";
import { AchievementItem } from "@/components/cards/achievement-item";
import { EventCard } from "@/components/cards/event-card";
import { NewsCard } from "@/components/cards/news-card";
import { PaperRow } from "@/components/cards/paper-row";
import { PersonCard } from "@/components/cards/person-card";
import { ProjectCard } from "@/components/cards/project-card";
import { ResearchCard } from "@/components/cards/research-card";
import { CircuitGrid } from "@/components/eee/circuit-grid";
import { MultimeterStat } from "@/components/eee/multimeter-stat";
import { ScopePanel } from "@/components/eee/scope-panel";
import { TraceDivider } from "@/components/eee/trace-divider";
import { Waveform } from "@/components/eee/waveform";
import { Container, SectionHeader } from "@/components/shared/page-header";
import {
  CardGridSkeleton,
  PeopleGridSkeleton,
  RowListSkeleton,
  StatRowSkeleton,
} from "@/components/shared/skeletons";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { listFeaturedAchievements } from "@/features/achievements/achievements.repo";
import { listFeaturedEvents } from "@/features/events/events.repo";
import { listPinnedNews, listNews } from "@/features/news/news.repo";
import { listRecentPapers } from "@/features/papers/papers.repo";
import { listFeaturedTeachers } from "@/features/people/people.repo";
import { listFeaturedProjects } from "@/features/projects/projects.repo";
import { listResearchAreas } from "@/features/research/research.repo";
import { getPublicStats, getSiteSettings } from "@/features/site/site.repo";

export const revalidate = 300;

/** Short, instrument-panel flavoured labels for the signal strip under the hero. */
const SIGNAL_TERMS = [
  "Power systems",
  "Embedded & VLSI",
  "Communications",
  "Control & automation",
  "Renewable energy",
  "Biomedical instrumentation",
  "Signal processing",
  "Machines & drives",
  "Power electronics",
  "Sensors & IoT",
] as const;

export default function HomePage() {
  return (
    <>
      <Hero />
      <Reveal className="border-b">
        <Marquee items={SIGNAL_TERMS} className="py-3.5" />
      </Reveal>
      <Container className="flex flex-col gap-20 py-16 sm:gap-24 sm:py-20 2xl:gap-28 2xl:py-24">
        <Suspense fallback={<CardGridSkeleton count={6} />}>
          <ResearchSection />
        </Suspense>
        <TraceDivider label="People" />
        <Suspense fallback={<PeopleGridSkeleton count={6} />}>
          <FacultySection />
        </Suspense>
        <TraceDivider label="Output" />
        <div className="grid gap-12 lg:grid-cols-[1.5fr_1fr] lg:gap-16">
          <Suspense fallback={<RowListSkeleton count={6} />}>
            <PapersSection />
          </Suspense>
          <Suspense fallback={<RowListSkeleton count={4} lines={1} />}>
            <NewsSection />
          </Suspense>
        </div>
        <TraceDivider label="Community" />
        <Suspense fallback={<CardGridSkeleton count={3} />}>
          <EventsSection />
        </Suspense>
        <Suspense fallback={<CardGridSkeleton count={3} />}>
          <ProjectsSection />
        </Suspense>
        <Suspense fallback={<RowListSkeleton count={3} />}>
          <AchievementsSection />
        </Suspense>
        <JoinBand />
      </Container>
    </>
  );
}

/** "Power Systems & Renewable Energy" → "power systems": short enough to rotate inline. */
function shortLabel(name: string) {
  const first = name.split(/\s(?:&|and)\s|,|\//i)[0] ?? name;
  return first.trim().toLowerCase();
}

async function Hero() {
  const [settings, areas] = await Promise.all([getSiteSettings(), listResearchAreas()]);
  const title =
    settings?.heroTitle ?? "Engineering the systems that power, connect and sense the world.";
  const subtitle = settings?.heroSubtitle ?? siteConfig.description;
  const rotating = areas.map((a) => shortLabel(a.name)).slice(0, 6);
  return (
    <Spotlight variant="hero" className="isolate overflow-hidden border-b">
      <CircuitGrid />
      <div
        aria-hidden="true"
        className="text-trace/50 pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-40 sm:h-56"
      >
        <Parallax distance={24} className="h-full">
          <Waveform grid kind="sine" className="h-full opacity-70" />
        </Parallax>
      </div>
      <Container className="relative grid items-center gap-12 py-20 sm:py-28 lg:grid-cols-[1.15fr_1fr] lg:gap-16 lg:py-32 2xl:py-40">
        <div className="flex flex-col gap-10">
          <div className="flex max-w-3xl flex-col gap-6 2xl:max-w-4xl">
            <span className="eyebrow animate-rise">
              {settings?.name ?? siteConfig.name} · {settings?.tagline ?? siteConfig.tagline}
            </span>
            <h1 className="animate-rise text-balance text-4xl font-semibold leading-[1.05] tracking-tight [animation-delay:90ms] sm:text-5xl lg:text-6xl 2xl:text-7xl">
              {title}
            </h1>
            <p className="text-muted-foreground animate-rise max-w-2xl text-pretty text-lg [animation-delay:180ms] sm:text-xl">
              {subtitle}
            </p>
            {rotating.length > 0 ? (
              <p className="num animate-rise flex flex-wrap items-center gap-x-2 text-sm [animation-delay:240ms] sm:text-base">
                <span className="text-trace" aria-hidden="true">
                  &gt;
                </span>
                <span className="text-muted-foreground">currently researching</span>
                <FlipWords words={rotating} className="text-primary font-semibold" />
                <span
                  aria-hidden="true"
                  className="bg-primary animate-blink h-4 w-2 rounded-[1px]"
                />
              </p>
            ) : null}
            <div className="animate-rise flex flex-wrap gap-3 [animation-delay:300ms]">
              <Button size="lg" asChild className="press">
                <Link href="/research">
                  Explore research <ArrowRight className="size-4" />
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild className="press bg-card/60">
                <Link href="/sign-up">Join as student or alumni</Link>
              </Button>
            </div>
          </div>
          <Suspense fallback={<StatRowSkeleton />}>
            <StatsRow />
          </Suspense>
        </div>
        <Reveal delay={0.25} y={24} className="hidden lg:block">
          <ScopePanel />
        </Reveal>
      </Container>
    </Spotlight>
  );
}

async function StatsRow() {
  const s = await getPublicStats();
  return (
    <div className="animate-rise grid max-w-4xl grid-cols-2 gap-3 [animation-delay:380ms] sm:grid-cols-4">
      <MultimeterStat animate label="Students" value={s.students} hint="Currently enrolled" />
      <MultimeterStat animate label="Alumni" value={s.alumni} hint="Across industry and academia" />
      <MultimeterStat
        animate
        label="Faculty"
        value={s.teachers}
        hint={`${s.researchAreas} research areas`}
      />
      <MultimeterStat animate label="Publications" value={s.papers} hint="Peer-reviewed" />
    </div>
  );
}

async function ResearchSection() {
  const areas = await listResearchAreas();
  return (
    <section className="flex flex-col gap-8">
      <Reveal>
        <SectionHeader
          eyebrow="Research"
          title="Six areas, one department"
          description="From the grid to the chip, our groups work on problems with real consequences for how energy, information and health systems are built."
          action={<MoreLink href="/research">All research areas</MoreLink>}
        />
      </Reveal>
      <RevealGroup className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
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

async function FacultySection() {
  const teachers = await listFeaturedTeachers(6);
  return (
    <section className="flex flex-col gap-8">
      <Reveal>
        <SectionHeader
          eyebrow="Faculty"
          title="The people leading the work"
          action={<MoreLink href="/people/teachers">All faculty</MoreLink>}
        />
      </Reveal>
      <RevealGroup className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6" stagger={0.05}>
        {teachers.map((t) => (
          <RevealItem key={t.id}>
            <PersonCard person={t} />
          </RevealItem>
        ))}
      </RevealGroup>
    </section>
  );
}

async function PapersSection() {
  const papers = await listRecentPapers(6);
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

async function NewsSection() {
  const [pinned, latest] = await Promise.all([
    listPinnedNews(null, 1),
    listNews({ role: null, limit: 4 }),
  ]);
  const items = [
    ...pinned,
    ...latest.items.filter((n) => !pinned.some((p) => p.id === n.id)),
  ].slice(0, 4);
  return (
    <Reveal as="section" delay={0.1} className="flex flex-col gap-6">
      <SectionHeader
        eyebrow="News"
        title="Latest from the department"
        action={<MoreLink href="/news">All news</MoreLink>}
      />
      <div className="flex flex-col gap-3">
        {items.map((n) => (
          <NewsCard key={n.id} item={n} compact />
        ))}
      </div>
    </Reveal>
  );
}

async function EventsSection() {
  const events = await listFeaturedEvents(3);
  if (events.length === 0) return null;
  return (
    <section className="flex flex-col gap-8">
      <Reveal>
        <SectionHeader
          eyebrow="Events"
          title="Coming up"
          action={<MoreLink href="/events">All events</MoreLink>}
        />
      </Reveal>
      <RevealGroup className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {events.map((e) => (
          <RevealItem key={e.id} className="h-full">
            <EventCard event={e} />
          </RevealItem>
        ))}
      </RevealGroup>
    </section>
  );
}

async function ProjectsSection() {
  const projects = await listFeaturedProjects(3);
  if (projects.length === 0) return null;
  return (
    <section className="flex flex-col gap-8">
      <Reveal>
        <SectionHeader
          eyebrow="Student work"
          title="Projects and theses"
          description="Built in our labs by undergraduates, reviewed by faculty, and shown here once approved."
          action={<MoreLink href="/projects">All projects</MoreLink>}
        />
      </Reveal>
      <RevealGroup className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {projects.map((p) => (
          <RevealItem key={p.id} className="h-full">
            <ProjectCard project={p} />
          </RevealItem>
        ))}
      </RevealGroup>
    </section>
  );
}

async function AchievementsSection() {
  const items = await listFeaturedAchievements(3);
  if (items.length === 0) return null;
  return (
    <Reveal as="section" className="flex flex-col gap-6">
      <SectionHeader
        eyebrow="Recognition"
        title="Awards and grants"
        action={<MoreLink href="/achievements">All achievements</MoreLink>}
      />
      <ul className="bg-card rounded-xl border px-5">
        {items.map((a) => (
          <AchievementItem key={a.id} item={a} />
        ))}
      </ul>
    </Reveal>
  );
}

function JoinBand() {
  return (
    <Reveal>
      <section className="bg-surface relative isolate overflow-hidden rounded-2xl border px-6 py-12 sm:px-12 sm:py-16 2xl:px-20 2xl:py-20">
        <CircuitGrid fade={false} className="opacity-60" />
        <BorderBeam />
        <div
          aria-hidden="true"
          className="text-primary/30 pointer-events-none absolute inset-y-0 right-0 -z-10 hidden w-1/2 lg:block"
        >
          <Parallax distance={18} className="h-full">
            <Waveform kind="ecg" className="h-full" />
          </Parallax>
        </div>
        <div className="flex max-w-xl flex-col gap-5">
          <span className="eyebrow">Member portal</span>
          <h2 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
            Part of the department? Claim your profile.
          </h2>
          <p className="text-muted-foreground text-pretty">
            Students and alumni can register with their student ID. Once an admin approves the
            request you get access to the directory, event registration, notices, project submission
            and opportunities.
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
