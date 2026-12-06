import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, ChevronRight } from "lucide-react";

import { Reveal, RevealGroup, RevealItem } from "@/components/astryx/reveal";
import { Spotlight } from "@/components/astryx/spotlight";
import { AchievementItem } from "@/components/cards/achievement-item";
import { EventCard } from "@/components/cards/event-card";
import { MemberTile } from "@/components/cards/member-tile";
import { NewsCard } from "@/components/cards/news-card";
import { PaperRow } from "@/components/cards/paper-row";
import { ResearchCard } from "@/components/cards/research-card";
import { InteractiveMolecule } from "@/components/eee/interactive-molecule";
import { MoleculeField } from "@/components/eee/molecule-field";
import { Container, SectionHeader } from "@/components/shared/page-header";
import {
  CardGridSkeleton,
  PeopleGridSkeleton,
  RowListSkeleton,
} from "@/components/shared/skeletons";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { listFeaturedAchievements } from "@/features/achievements/achievements.repo";
import { listFeaturedEvents } from "@/features/events/events.repo";
import { listNews, listPinnedNews } from "@/features/news/news.repo";
import { listRecentPapers } from "@/features/papers/papers.repo";
import { listAllAlumni, listLabStudents, listLeadership } from "@/features/people/people.repo";
import { listResearchAreas } from "@/features/research/research.repo";
import { getSiteSettings } from "@/features/site/site.repo";

export const revalidate = 300;

export default function HomePage() {
  return (
    <>
      <Hero />
      <Container className="flex flex-col gap-20 py-16 sm:gap-24 sm:py-20 2xl:gap-28 2xl:py-24">
        <Suspense fallback={<PeopleGridSkeleton count={2} />}>
          <LeadershipSection />
        </Suspense>
        <Suspense fallback={<CardGridSkeleton count={4} />}>
          <ResearchSection />
        </Suspense>
        <Suspense fallback={<PeopleGridSkeleton count={4} />}>
          <CommunitySection />
        </Suspense>
        <div className="grid gap-12 lg:grid-cols-[1.5fr_1fr] lg:gap-16">
          <Suspense fallback={<RowListSkeleton count={5} />}>
            <PapersSection />
          </Suspense>
          <Suspense fallback={<RowListSkeleton count={4} lines={1} />}>
            <NewsSection />
          </Suspense>
        </div>
        <Suspense fallback={<CardGridSkeleton count={3} />}>
          <EventsSection />
        </Suspense>
        <Suspense fallback={<RowListSkeleton count={3} />}>
          <AchievementsSection />
        </Suspense>
        <JoinBand />
      </Container>
    </>
  );
}

async function Hero() {
  const [settings, students, alumni] = await Promise.all([
    getSiteSettings(),
    listLabStudents(),
    listAllAlumni(),
  ]);
  const countries = new Set(alumni.map((a) => a.country).filter(Boolean)).size;
  const stats: Array<[string, number]> = [
    ["Running students", students.length],
    ["Alumni", alumni.length],
    ["Countries reached", countries],
  ];
  return (
    <section className="relative isolate overflow-hidden bg-[linear-gradient(135deg,#0a1f6b,#12308f_55%,#1d5fc0)] text-white">
      <InteractiveMolecule className="absolute -right-10 top-1/2 -z-10 h-[130%] -translate-y-1/2 text-sky-200/40 sm:-right-4 lg:right-6" />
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
        <dl className="animate-rise grid grid-cols-3 gap-px self-end overflow-hidden rounded-xl border border-white/20 bg-white/20 [animation-delay:340ms]">
          {stats.map(([label, n]) => (
            <div key={label} className="bg-[#0a1f6b]/70 p-4 backdrop-blur sm:p-5">
              <dd className="font-display text-3xl font-semibold leading-none sm:text-4xl">{n}</dd>
              <dt className="mt-2 text-[11px] uppercase tracking-wider text-sky-200">{label}</dt>
            </div>
          ))}
        </dl>
      </Container>
    </section>
  );
}

async function LeadershipSection() {
  const [directors, board] = await Promise.all([
    listLeadership("joint-director"),
    listLeadership("advisory"),
  ]);
  if (directors.length === 0 && board.length === 0) return null;
  return (
    <section className="flex flex-col gap-8">
      <Reveal>
        <SectionHeader
          eyebrow="Leadership"
          title="Directed by two Joint Directors, guided by an Advisory Board"
          action={<MoreLink href="/leadership">Leadership</MoreLink>}
        />
      </Reveal>
      <RevealGroup className="grid gap-4 md:grid-cols-2" stagger={0.06}>
        {directors.map((d) => (
          <RevealItem key={d.id}>
            <MemberTile
              person={d}
              meta={d.designation}
              className="p-5 [&_span:first-of-type]:text-base"
            />
          </RevealItem>
        ))}
      </RevealGroup>
      {board.length > 0 ? (
        <Reveal>
          <p className="text-muted-foreground text-sm">
            Advisory Board: {board.map((b) => `${b.fullName} (${b.designation})`).join(" · ")}
          </p>
        </Reveal>
      ) : null}
    </section>
  );
}

async function ResearchSection() {
  const areas = await listResearchAreas();
  if (areas.length === 0) return null;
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

async function CommunitySection() {
  const [students, alumni] = await Promise.all([listLabStudents(), listAllAlumni()]);
  const latestBatches = [...new Set(students.map((s) => s.batch).filter(Boolean))]
    .sort((a, b) => Number(b) - Number(a))
    .slice(0, 4);
  const byCountry = new Map<string, number>();
  for (const a of alumni)
    byCountry.set(a.country ?? "Elsewhere", (byCountry.get(a.country ?? "Elsewhere") ?? 0) + 1);
  const top = [...byCountry.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);

  return (
    <section className="flex flex-col gap-8">
      <Reveal>
        <SectionHeader
          eyebrow="People"
          title="Students today, researchers tomorrow"
          description="Lab members work in thesis teams under a Joint Director. Many continue to graduate programmes abroad."
        />
      </Reveal>
      <div className="grid gap-4 lg:grid-cols-2">
        <Reveal className="bg-card flex flex-col gap-4 rounded-xl border p-6">
          <h3 className="font-display text-xl font-semibold">Running students</h3>
          <p className="text-muted-foreground text-sm">
            {students.length} students across batches{" "}
            {latestBatches.length ? latestBatches.map((b) => b).join(", ") : "—"} and earlier,
            grouped by supervisor.
          </p>
          <MoreLink href="/people/students">See all students</MoreLink>
        </Reveal>
        <Reveal delay={0.08} className="bg-card flex flex-col gap-4 rounded-xl border p-6">
          <h3 className="font-display text-xl font-semibold">Alumni abroad</h3>
          {top.length ? (
            <ul className="flex flex-wrap gap-2">
              {top.map(([c, n]) => (
                <li
                  key={c}
                  className="bg-accent text-accent-foreground rounded-full px-3 py-1 text-sm font-medium"
                >
                  {c} <span className="num opacity-70">{n}</span>
                </li>
              ))}
            </ul>
          ) : null}
          <MoreLink href="/people/alumni">Where alumni went</MoreLink>
        </Reveal>
      </div>
    </section>
  );
}

async function PapersSection() {
  const papers = await listRecentPapers(6);
  if (papers.length === 0) return <div />;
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
  if (items.length === 0) return <div />;
  return (
    <Reveal as="section" delay={0.1} className="flex flex-col gap-6">
      <SectionHeader
        eyebrow="News"
        title="Latest from the lab"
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
          title="Seminars and events"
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

async function AchievementsSection() {
  const items = await listFeaturedAchievements(3);
  if (items.length === 0) return null;
  return (
    <Reveal as="section" className="flex flex-col gap-6">
      <SectionHeader
        eyebrow="Recognition"
        title="Scholarships, awards and admissions"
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
