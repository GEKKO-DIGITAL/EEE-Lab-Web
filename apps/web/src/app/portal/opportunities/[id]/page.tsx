import { profileKindOf } from "@/components/eee/profile-icon";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Building2, Clock, ExternalLink, Mail, MapPin } from "lucide-react";

import { atLeast } from "@eee/rbac";
import { OPPORTUNITY_KIND_LABEL } from "@eee/schemas";

import { PersonChip } from "@/components/cards/person-card";
import { RichText } from "@/components/shared/rich-text";
import { StatusPill } from "@/components/shared/status-pill";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ApplyForm } from "@/features/opportunities/components/apply-form";
import {
  getApplication,
  getOpportunity,
  listApplications,
} from "@/features/opportunities/opportunities.repo";
import { getPersonById, toPublic } from "@/features/people/people.repo";
import { requirePermission } from "@/lib/auth/guards";
import { formatDate, formatDateLong } from "@/lib/format";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const o = await getOpportunity(id);
  return { title: o?.title ?? "Opportunity" };
}

export default async function OpportunityPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("opportunities:apply");
  const { id } = await params;
  const opp = await getOpportunity(id);
  if (!opp) notFound();
  const isPoster = opp.postedByUid === user.uid;
  const isAdmin = atLeast(user.role, "admin");
  if (opp.status !== "published" && !isPoster && !isAdmin) notFound();

  const [application, poster, applicants] = await Promise.all([
    getApplication(opp.id, user.uid),
    opp.postedBy
      ? getPersonById(opp.postedBy.personId).then((p) => (p ? toPublic(p) : null))
      : null,
    isPoster || isAdmin ? listApplications(opp.id, 100) : [],
  ]);
  const expired = !!opp.deadline && new Date(opp.deadline).getTime() < Date.now();
  const external = !!(opp.applyUrl || opp.applyEmail);

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/portal/opportunities"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> Opportunities
      </Link>
      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <article className="flex flex-col gap-6">
          <header className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="num text-[10px] uppercase tracking-wider">
                {OPPORTUNITY_KIND_LABEL[opp.kind]}
              </Badge>
              {opp.status !== "published" ? (
                <StatusPill status={opp.status === "review" ? "pending" : opp.status} />
              ) : null}
              {expired ? <Badge variant="secondary">Deadline passed</Badge> : null}
            </div>
            <h1 className="text-balance text-3xl font-semibold tracking-tight">{opp.title}</h1>
            <p className="text-muted-foreground inline-flex items-center gap-2 text-lg">
              <Building2 className="size-4" /> {opp.organization}
            </p>
            {opp.summary ? (
              <p className="text-muted-foreground text-pretty">{opp.summary}</p>
            ) : null}
          </header>
          <RichText text={opp.description} className="max-w-3xl text-[15px] leading-relaxed" />
          {(isPoster || isAdmin) && applicants.length > 0 ? (
            <section className="bg-card flex flex-col gap-3 rounded-xl border p-4">
              <h2 className="text-sm font-semibold">
                Applicants <span className="num text-muted-foreground">({applicants.length})</span>
              </h2>
              <ul className="divide-y">
                {applicants.map((a) => (
                  <li key={a.uid} className="flex flex-col gap-1 py-3 text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-medium">{a.name}</span>
                      <span className="num text-muted-foreground text-xs">
                        {formatDate(a.appliedAt)}
                      </span>
                    </div>
                    <a href={`mailto:${a.email}`} className="text-primary text-xs hover:underline">
                      {a.email}
                    </a>
                    {a.message ? <p className="text-muted-foreground">{a.message}</p> : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </article>
        <aside className="bg-card flex h-fit flex-col gap-5 rounded-xl border p-5 lg:sticky lg:top-24">
          <dl className="flex flex-col gap-4 text-sm">
            <div className="flex gap-3">
              <MapPin className="text-muted-foreground mt-0.5 size-4 shrink-0" />
              <div>
                <dt className="text-muted-foreground text-xs">Location</dt>
                <dd className="font-medium">
                  {opp.isRemote ? "Remote" : (opp.location ?? "On site")}
                </dd>
              </div>
            </div>
            {opp.deadline ? (
              <div className="flex gap-3">
                <Clock className="text-muted-foreground mt-0.5 size-4 shrink-0" />
                <div>
                  <dt className="text-muted-foreground text-xs">Apply by</dt>
                  <dd className="num font-medium">{formatDateLong(opp.deadline)}</dd>
                </div>
              </div>
            ) : null}
            {poster ? (
              <div className="flex flex-col gap-1.5">
                <dt className="text-muted-foreground text-xs">Posted by</dt>
                <dd>
                  <PersonChip
                    name={poster.fullName}
                    slug={poster.slug}
                    kind={profileKindOf(poster.type)}
                    sub={poster.currentOrganization ?? poster.designation}
                  />
                </dd>
              </div>
            ) : null}
          </dl>
          {opp.status !== "published" ? (
            <p className="text-muted-foreground text-xs">
              {opp.status === "review"
                ? "Awaiting moderation by the department office."
                : "This posting is closed."}
            </p>
          ) : expired ? null : external ? (
            <div className="flex flex-col gap-2">
              {opp.applyUrl ? (
                <Button asChild className="w-full">
                  <a href={opp.applyUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="size-4" /> Apply on their site
                  </a>
                </Button>
              ) : null}
              {opp.applyEmail ? (
                <Button variant="outline" asChild className="w-full">
                  <a href={`mailto:${opp.applyEmail}?subject=${encodeURIComponent(opp.title)}`}>
                    <Mail className="size-4" /> Apply by email
                  </a>
                </Button>
              ) : null}
            </div>
          ) : isPoster ? (
            <p className="text-muted-foreground text-xs">
              Applicants appear on the left as they apply.
            </p>
          ) : (
            <ApplyForm
              opportunityId={opp.id}
              applied={!!application}
              appliedAt={application?.appliedAt}
            />
          )}
        </aside>
      </div>
    </div>
  );
}
