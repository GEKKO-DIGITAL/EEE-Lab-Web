import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ExternalLink, Github } from "lucide-react";

import type { PersonPublic, ProjectPublic, ResearchAreaPublic } from "@eee/schemas";

import { PersonChip } from "@/components/cards/person-card";
import { Container } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const TYPE_LABEL: Record<ProjectPublic["type"], string> = {
  project: "Project",
  thesis: "Thesis",
  capstone: "Capstone",
};

export function ProjectDetail({
  project,
  students,
  supervisor,
  areas,
  backHref,
  backLabel,
  aside,
}: {
  project: ProjectPublic;
  students: PersonPublic[];
  supervisor: PersonPublic | null;
  areas: ResearchAreaPublic[];
  backHref: string;
  backLabel: string;
  aside?: React.ReactNode;
}) {
  const byId = new Map(students.map((s) => [s.id, s]));
  return (
    <Container className="flex flex-col gap-10 py-10 sm:py-14" size="lg">
      <Link
        href={backHref}
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> {backLabel}
      </Link>
      {project.coverUrl ? (
        <div className="bg-surface-2 relative aspect-[21/9] w-full overflow-hidden rounded-2xl border">
          <Image
            src={project.coverUrl}
            alt=""
            fill
            priority
            sizes="(max-width: 1024px) 100vw, 1024px"
            className="object-cover"
          />
        </div>
      ) : null}
      <div className="grid gap-10 lg:grid-cols-[1fr_300px]">
        <article className="flex min-w-0 flex-col gap-6">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="num text-[10px] uppercase tracking-wider">
                {TYPE_LABEL[project.type]}
              </Badge>
              <span className="num text-muted-foreground text-sm">{project.year}</span>
            </div>
            <h1 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
              {project.title}
            </h1>
            {project.summary ? (
              <p className="text-muted-foreground text-pretty text-lg">{project.summary}</p>
            ) : null}
          </div>
          {project.abstract ? (
            <section className="flex flex-col gap-3">
              <h2 className="text-muted-foreground text-sm font-semibold uppercase tracking-wide">
                Abstract
              </h2>
              <div className="max-w-3xl space-y-4 text-pretty text-[15px] leading-relaxed">
                {project.abstract.split(/\n{2,}/).map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </div>
            </section>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {project.repoUrl ? (
              <Button variant="outline" size="sm" asChild>
                <a href={project.repoUrl} target="_blank" rel="noopener noreferrer">
                  <Github className="size-4" /> Source code
                </a>
              </Button>
            ) : null}
            {project.demoUrl ? (
              <Button variant="outline" size="sm" asChild>
                <a href={project.demoUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="size-4" /> Demo
                </a>
              </Button>
            ) : null}
          </div>
        </article>
        <aside className="flex flex-col gap-6">
          <section className="flex flex-col gap-3">
            <h2 className="text-muted-foreground text-sm font-semibold uppercase tracking-wide">
              Students
            </h2>
            <ul className="flex flex-col gap-3">
              {project.students.map((s) => {
                const p = byId.get(s.personId);
                return (
                  <li key={s.personId}>
                    <PersonChip
                      name={s.name}
                      slug={p?.slug ?? s.slug}
                      kind="student"
                      sub={p?.batch ? `Batch ${p.batch}` : null}
                    />
                  </li>
                );
              })}
            </ul>
          </section>
          {project.supervisor ? (
            <section className="flex flex-col gap-3">
              <h2 className="text-muted-foreground text-sm font-semibold uppercase tracking-wide">
                Supervisor
              </h2>
              <PersonChip
                name={project.supervisor.name}
                slug={supervisor?.slug ?? project.supervisor.slug}
                kind="teacher"
                sub={supervisor?.designation}
              />
            </section>
          ) : null}
          {areas.length > 0 ? (
            <section className="flex flex-col gap-2">
              <h2 className="text-muted-foreground text-sm font-semibold uppercase tracking-wide">
                Research areas
              </h2>
              <ul className="flex flex-col gap-1.5">
                {areas.map((a) => (
                  <li key={a.id}>
                    <Link
                      href={`/research/${a.slug}`}
                      className="text-primary text-sm font-medium hover:underline"
                    >
                      {a.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {project.tags.length > 0 ? (
            <section className="flex flex-col gap-2">
              <h2 className="text-muted-foreground text-sm font-semibold uppercase tracking-wide">
                Tags
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {project.tags.map((t) => (
                  <Badge key={t} variant="secondary" className="font-normal">
                    {t}
                  </Badge>
                ))}
              </div>
            </section>
          ) : null}
          {aside}
        </aside>
      </div>
    </Container>
  );
}
