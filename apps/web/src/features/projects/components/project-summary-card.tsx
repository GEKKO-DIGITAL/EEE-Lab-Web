import Link from "next/link";
import { ExternalLink, Github } from "lucide-react";

import { PROJECT_STATUS_LABEL, type Project, type ResearchAreaPublic } from "@eee/schemas";

import { StatusPill } from "@/components/shared/status-pill";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/format";

/** Read-only project rendering used by the student and teacher portal views. */
export function ProjectSummaryCard({
  project,
  areas,
}: {
  project: Project;
  areas: ResearchAreaPublic[];
}) {
  return (
    <article className="bg-card flex flex-col gap-6 rounded-xl border p-6">
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill status={project.status} />
          <Badge variant="outline" className="num text-[10px] uppercase tracking-wider">
            {project.type}
          </Badge>
          <span className="num text-muted-foreground text-sm">{project.year}</span>
          {project.status === "published" ? (
            <Link
              href={`/projects/${project.slug}`}
              className="text-primary ml-auto inline-flex items-center gap-1 text-xs font-medium hover:underline"
              target="_blank"
            >
              Public page <ExternalLink className="size-3" />
            </Link>
          ) : null}
        </div>
        <h1 className="text-balance text-2xl font-semibold tracking-tight">{project.title}</h1>
        {project.summary ? (
          <p className="text-muted-foreground text-pretty">{project.summary}</p>
        ) : null}
      </header>

      <dl className="grid gap-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground text-xs">Students</dt>
          <dd className="font-medium">{project.students.map((s) => s.name).join(", ")}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs">Supervisor</dt>
          <dd className="font-medium">
            {project.supervisor?.name ?? <span className="text-warning">Not set</span>}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs">Research areas</dt>
          <dd className="font-medium">
            {areas.length ? areas.map((a) => a.name).join(", ") : "—"}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs">Timeline</dt>
          <dd className="num font-medium">
            Created {formatDate(project.createdAt)}
            {project.submittedAt ? ` · Submitted ${formatDate(project.submittedAt)}` : ""}
            {project.reviewedAt
              ? ` · ${PROJECT_STATUS_LABEL[project.status]} ${formatDate(project.reviewedAt)}`
              : ""}
          </dd>
        </div>
      </dl>

      {project.abstract ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-muted-foreground text-xs font-semibold uppercase tracking-wide">
            Abstract
          </h2>
          <div className="space-y-3 text-pretty text-[15px] leading-relaxed">
            {project.abstract.split(/\n{2,}/).map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
        </section>
      ) : (
        <p className="text-muted-foreground rounded-md border border-dashed p-3 text-sm">
          No abstract yet.
        </p>
      )}

      {project.tags.length > 0 || project.repoUrl || project.demoUrl ? (
        <footer className="flex flex-wrap items-center gap-2">
          {project.tags.map((t) => (
            <Badge key={t} variant="secondary" className="font-normal">
              {t}
            </Badge>
          ))}
          {project.repoUrl ? (
            <a
              href={project.repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary ml-auto inline-flex items-center gap-1 text-xs font-medium hover:underline"
            >
              <Github className="size-3.5" /> Source
            </a>
          ) : null}
          {project.demoUrl ? (
            <a
              href={project.demoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary inline-flex items-center gap-1 text-xs font-medium hover:underline"
            >
              <ExternalLink className="size-3.5" /> Demo
            </a>
          ) : null}
        </footer>
      ) : null}
    </article>
  );
}
