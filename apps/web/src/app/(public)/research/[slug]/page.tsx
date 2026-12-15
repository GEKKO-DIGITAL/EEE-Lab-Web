import { isPublicRouteDisabled } from "@eee/rbac";

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { PaperRow } from "@/components/cards/paper-row";
import { PersonCard, PersonChip } from "@/components/cards/person-card";
import { ProjectCard } from "@/components/cards/project-card";
import { MultimeterStat } from "@/components/eee/multimeter-stat";
import { Icon } from "@/components/icons";
import { JsonLd } from "@/components/shared/json-ld";
import { Container, SectionHeader } from "@/components/shared/page-header";
import { RichText } from "@/components/shared/rich-text";
import { listPapers } from "@/features/papers/papers.repo";
import { getPersonById, listPeople, toPublic } from "@/features/people/people.repo";
import { listProjects } from "@/features/projects/projects.repo";
import {
  getResearchAreaBySlug,
  toResearchPublicWithCover,
} from "@/features/research/research.repo";
import { buildBreadcrumbJsonLd, buildPageMetadata } from "@/lib/seo";

// Switched off for now (see DISABLED_PUBLIC_PREFIXES in @eee/rbac).
const showProjects = !isPublicRouteDisabled("/projects");

export const revalidate = 3600;

// Rendered on first visit, then served from the ISR cache (no build-time Firestore reads).
export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const raw = await getResearchAreaBySlug(slug);
  if (!raw || !raw.active) notFound();
  const a = await toResearchPublicWithCover(raw);
  return buildPageMetadata({
    title: a.name,
    description:
      a.summary ??
      `${a.name} research at the Materials Research and Simulation Lab (MRSL), Department of EEE, IIUC.`,
    path: `/research/${a.slug}`,
    image: a.coverUrl,
  });
}

export default async function ResearchAreaPage({ params }: Props) {
  const { slug } = await params;
  const raw = await getResearchAreaBySlug(slug);
  if (!raw || !raw.active) notFound();
  const area = await toResearchPublicWithCover(raw);
  const [headRaw, teachers, students, papers, projects] = await Promise.all([
    area.headPersonId ? getPersonById(area.headPersonId) : null,
    listPeople({ type: "teacher", researchAreaId: area.id, limit: 12 }),
    listPeople({ type: "student", researchAreaId: area.id, limit: 8 }),
    listPapers({ researchAreaId: area.id, limit: 8 }),
    listProjects({ researchAreaId: area.id, limit: 3 }),
  ]);
  const head = headRaw ? await toPublic(headRaw) : null;

  return (
    <Container className="flex flex-col gap-12 py-10 sm:py-14">
      <JsonLd
        data={buildBreadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "Research Areas", path: "/research" },
          { name: area.name, path: `/research/${area.slug}` },
        ])}
      />
      <Link
        href="/research"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> Research areas
      </Link>
      <header className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="flex min-w-0 flex-col gap-5">
          <span className="bg-accent text-accent-foreground flex size-12 items-center justify-center rounded-xl">
            <Icon name={area.icon} className="size-6" />
          </span>
          <h1 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
            {area.name}
          </h1>
          {area.summary ? (
            <p className="text-muted-foreground max-w-2xl text-pretty text-lg">{area.summary}</p>
          ) : null}
          {area.description ? (
            <RichText text={area.description} className="max-w-3xl text-[15px] leading-relaxed" />
          ) : null}
          {head ? (
            <div className="flex flex-col gap-1.5">
              <span className="text-muted-foreground text-xs uppercase tracking-wide">
                Area head
              </span>
              <PersonChip
                name={head.fullName}
                slug={head.slug}
                kind="teacher"
                sub={head.designation}
              />
            </div>
          ) : null}
        </div>
        <div className="grid grid-cols-3 gap-2 sm:gap-3 lg:grid-cols-1">
          <MultimeterStat label="People" value={area.memberCount} />
          <MultimeterStat label="Papers" value={area.paperCount} />
          <MultimeterStat label="Projects" value={area.projectCount} />
        </div>
      </header>

      {area.coverUrl ? (
        <div className="bg-muted aspect-[21/9] w-full overflow-hidden rounded-2xl border">
          {/* Resolved server-side URL (signed Storage or demo media route). */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={area.coverUrl} alt={area.name} className="size-full object-cover" />
        </div>
      ) : null}

      {teachers.items.length > 0 ? (
        <section className="flex flex-col gap-6">
          <SectionHeader
            eyebrow="Supervisors"
            title="Supervisors in this area"
            action={
              <Link
                href={`/people/teachers?area=${area.id}`}
                className="text-primary text-sm font-medium hover:underline"
              >
                See all
              </Link>
            }
          />
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {teachers.items.map((t) => (
              <PersonCard key={t.id} person={t} />
            ))}
          </div>
        </section>
      ) : null}

      {papers.items.length > 0 ? (
        <section className="flex flex-col gap-6">
          <SectionHeader
            eyebrow="Publications"
            title="Recent papers"
            action={
              <Link
                href={`/papers?area=${area.id}`}
                className="text-primary text-sm font-medium hover:underline"
              >
                All papers in this area
              </Link>
            }
          />
          <div className="bg-card rounded-xl border px-4">
            {papers.items.map((p) => (
              <PaperRow key={p.id} paper={p} />
            ))}
          </div>
        </section>
      ) : null}

      {showProjects && projects.items.length > 0 ? (
        <section className="flex flex-col gap-6">
          <SectionHeader
            eyebrow="Student work"
            title="Projects and theses"
            action={
              <Link
                href={`/projects?area=${area.id}`}
                className="text-primary text-sm font-medium hover:underline"
              >
                All projects
              </Link>
            }
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {projects.items.map((p) => (
              <ProjectCard key={p.id} project={p} />
            ))}
          </div>
        </section>
      ) : null}

      {students.items.length > 0 ? (
        <section className="flex flex-col gap-6">
          <SectionHeader
            eyebrow="Students"
            title="Students working here"
            action={
              <Link
                href={`/people/students?area=${area.id}`}
                className="text-primary text-sm font-medium hover:underline"
              >
                See all
              </Link>
            }
          />
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-8">
            {students.items.map((s) => (
              <PersonCard key={s.id} person={s} />
            ))}
          </div>
        </section>
      ) : null}
    </Container>
  );
}
