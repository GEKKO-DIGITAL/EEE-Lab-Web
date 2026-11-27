import { profileKindOf } from "@/components/eee/profile-icon";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, FileText, Quote } from "lucide-react";

import { PAPER_TYPE_LABEL } from "@eee/schemas";

import { PersonChip } from "@/components/cards/person-card";
import { Container } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getPaper, toPaperPublic } from "@/features/papers/papers.repo";
import { getPeopleByIds, toPublic } from "@/features/people/people.repo";
import { getResearchAreasByIds } from "@/features/research/research.repo";
import { getViewer } from "@/lib/auth/session";
import { resolveUrl } from "@/lib/storage";

export const revalidate = 600;

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const paper = await getPaper(id);
  if (!paper || paper.status !== "published") notFound();
  return {
    title: paper.title,
    description:
      paper.abstract?.slice(0, 160) ??
      `${paper.venue ?? PAPER_TYPE_LABEL[paper.type]} · ${paper.year}`,
  };
}

export default async function PaperPage({ params }: Props) {
  const { id } = await params;
  const raw = await getPaper(id);
  if (!raw || raw.status !== "published") notFound();
  const paper = toPaperPublic(raw);
  const [people, areas, viewer] = await Promise.all([
    getPeopleByIds(paper.authorIds),
    getResearchAreasByIds(paper.researchAreaIds),
    getViewer(),
  ]);
  const authors = await Promise.all(people.map(toPublic));
  const byId = new Map(authors.map((a) => [a.id, a]));
  const pdfUrl =
    paper.hasPdf && raw.pdfPath
      ? await resolveUrl(raw.pdfPath, { private: true }).catch(() => null)
      : null;
  const canSeePdf = Boolean(pdfUrl);

  return (
    <Container className="flex flex-col gap-10 py-10 sm:py-14">
      <div className="flex flex-col gap-6">
        <Link
          href="/papers"
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
        >
          <ArrowLeft className="size-4" /> Publications
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="num text-[10px] uppercase tracking-wider">
            {PAPER_TYPE_LABEL[paper.type]}
          </Badge>
          <span className="num text-muted-foreground text-sm">{paper.year}</span>
          {paper.venue ? (
            <span className="text-muted-foreground text-sm italic">· {paper.venue}</span>
          ) : null}
        </div>
        <h1 className="max-w-4xl text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
          {paper.title}
        </h1>
        <ol className="flex flex-wrap gap-x-4 gap-y-2">
          {paper.authors.map((a, i) => {
            const person = a.personId ? byId.get(a.personId) : undefined;
            return (
              <li key={`${a.name}-${i}`} className="flex items-center gap-1.5">
                {person ? (
                  <PersonChip
                    name={person.fullName}
                    slug={person.slug}
                    kind={profileKindOf(person.type)}
                    sub={a.corresponding ? "Corresponding author" : null}
                  />
                ) : (
                  <span className="text-muted-foreground text-sm">
                    {a.name}
                    {a.corresponding ? " *" : ""}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
        <div className="flex flex-wrap gap-2">
          {paper.doi ? (
            <Button variant="outline" size="sm" asChild>
              <a href={`https://doi.org/${paper.doi}`} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-4" /> DOI
              </a>
            </Button>
          ) : null}
          {paper.externalUrl ? (
            <Button variant="outline" size="sm" asChild>
              <a href={paper.externalUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-4" /> Publisher page
              </a>
            </Button>
          ) : null}
          {canSeePdf ? (
            <Button size="sm" asChild>
              <a href={pdfUrl!} target="_blank" rel="noopener noreferrer">
                <FileText className="size-4" /> PDF
              </a>
            </Button>
          ) : paper.hasPdf && !viewer ? (
            <Button size="sm" variant="secondary" asChild>
              <Link href="/sign-in">Sign in for PDF</Link>
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-10 lg:grid-cols-[1fr_280px]">
        <article className="flex flex-col gap-6">
          {paper.abstract ? (
            <section className="flex flex-col gap-3">
              <h2 className="text-muted-foreground text-sm font-semibold uppercase tracking-wide">
                Abstract
              </h2>
              <p className="max-w-3xl text-pretty text-[15px] leading-relaxed">{paper.abstract}</p>
            </section>
          ) : null}
          <section className="bg-surface flex flex-col gap-3 rounded-xl border p-5">
            <h2 className="text-muted-foreground flex items-center gap-2 text-sm font-semibold uppercase tracking-wide">
              <Quote className="size-4" /> Cite
            </h2>
            <p className="num text-muted-foreground select-all break-words text-sm leading-relaxed">
              {paper.authorNames.join(", ")} ({paper.year}). {paper.title}.{" "}
              {paper.venue ? <em>{paper.venue}.</em> : null}
              {paper.doi ? ` https://doi.org/${paper.doi}` : ""}
            </p>
          </section>
        </article>
        <aside className="flex flex-col gap-6">
          {areas.length > 0 ? (
            <div className="flex flex-col gap-2">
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
            </div>
          ) : null}
          {paper.tags.length > 0 ? (
            <div className="flex flex-col gap-2">
              <h2 className="text-muted-foreground text-sm font-semibold uppercase tracking-wide">
                Keywords
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {paper.tags.map((t) => (
                  <Badge key={t} variant="secondary" className="font-normal">
                    {t}
                  </Badge>
                ))}
              </div>
            </div>
          ) : null}
          {paper.citationCount != null ? (
            <div className="flex flex-col gap-1">
              <h2 className="text-muted-foreground text-sm font-semibold uppercase tracking-wide">
                Citations
              </h2>
              <span className="num text-2xl font-semibold">{paper.citationCount}</span>
            </div>
          ) : null}
        </aside>
      </div>
    </Container>
  );
}
