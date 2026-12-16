import "server-only";

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Download, Mail, Phone } from "lucide-react";

import { isMember, isPublicRouteDisabled, isStaff } from "@eee/rbac";
import {
  isAcademicProfile,
  LAB_ROLE_LABEL,
  PROFILE_PUBLICATION_TYPE_LABEL,
  type ProfilePublication,
} from "@eee/schemas";

import { AchievementItem } from "@/components/cards/achievement-item";
import { PaperAuthorList } from "@/components/cards/paper-author-list";
import { PaperRow } from "@/components/cards/paper-row";
import { QuartileBadge } from "@/components/cards/quartile-badge";
import { ProjectCard } from "@/components/cards/project-card";
import { personRole, personSubtitle } from "@/components/cards/person-card";
import { EmailLink } from "@/components/shared/email-link";
import { PersonPhoto } from "@/components/shared/person-photo";
import { PROFILE_LINKS } from "@/components/shared/brand-icons";
import { Container, SectionHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { JsonLd } from "@/components/shared/json-ld";
import { listAchievementsForPerson } from "@/features/achievements/achievements.repo";
import { listPapersByAuthor } from "@/features/papers/papers.repo";
import { profilePublicationKey } from "@/features/papers/profile-sync";
import {
  AcademicProfileTabs,
  type AcademicProfileTab,
} from "@/features/people/components/academic-profile-tabs";
import { getPersonById, getPersonBySlug, toMember, toPublic } from "@/features/people/people.repo";
import { listProjects } from "@/features/projects/projects.repo";
import { getResearchAreasByIds } from "@/features/research/research.repo";
import { getUserByUid } from "@/features/auth/users.repo";
import type { LoadViewer } from "@/lib/routes/viewer-source";
import { buildBreadcrumbJsonLd, buildPersonJsonLd, seoImageUrl } from "@/lib/seo";

// Sections that are switched off for now (see DISABLED_PUBLIC_PREFIXES in @eee/rbac).
const showProjects = !isPublicRouteDisabled("/projects");
const showAchievements = !isPublicRouteDisabled("/achievements");

export type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata(
  { params }: Props,
  loadViewer: LoadViewer,
): Promise<Metadata> {
  const { slug } = await params;
  const p = await getPersonBySlug(slug);
  if (!p) notFound();
  if (p.visibility === "hidden" || p.visibility === "members") {
    const viewer = await loadViewer();
    const ownerOrStaff = Boolean(viewer && (viewer.uid === p.userUid || isStaff(viewer.role)));
    const allowed =
      p.visibility === "hidden" ? ownerOrStaff : ownerOrStaff || isMember(viewer?.role);
    // A real 404 (not a 200 with noindex), and no name/headline leaked in <title> or <meta>.
    if (!allowed) notFound();
  }
  const pub = await toPublic(p);
  const description = p.headline ?? personSubtitle(pub);
  const img = p.visibility === "public" ? seoImageUrl(pub.photoPath) : null;
  const canonical = `/people/${p.slug}`;
  return {
    title: p.fullName,
    description,
    alternates: { canonical },
    ...(p.visibility !== "public"
      ? { robots: { index: false, follow: false } }
      : {
          openGraph: {
            type: "profile",
            title: `${p.fullName} · MRSL`,
            description,
            url: canonical,
            firstName: p.firstName,
            lastName: p.lastName,
            ...(img ? { images: [{ url: img, alt: p.fullName }] } : {}),
          },
          twitter: {
            card: "summary_large_image",
            title: `${p.fullName} · MRSL`,
            description,
            ...(img ? { images: [img] } : {}),
          },
        }),
  };
}

export async function renderPersonPage({ params }: Props, loadViewer: LoadViewer) {
  const { slug } = await params;
  const raw = await getPersonBySlug(slug);
  if (!raw) notFound();
  // Public faculty/advisor profiles never expose private student IDs or member-only gates,
  // so skip reading cookies to allow full-route ISR/CDN caching on leadership & supervisor pages.
  const needsViewer =
    raw.visibility !== "public" || raw.type === "student" || raw.type === "alumni";
  const viewer = needsViewer ? await loadViewer() : null;
  const isOwnerOrStaff = Boolean(viewer && (viewer.uid === raw.userUid || isStaff(viewer.role)));
  if (raw.visibility === "hidden" && !isOwnerOrStaff) notFound();
  const member = isMember(viewer?.role);
  if (raw.visibility === "members" && !member && !isOwnerOrStaff) notFound();

  const resolved =
    member || isOwnerOrStaff ? await toMember(raw) : { ...(await toPublic(raw)), studentId: null };
  // Fall back to the linked account's photo (the one the dashboard shows) until the profile
  // gets its own, so the public page and the dashboard never disagree.
  const accountPhoto =
    !resolved.photoPath && raw.userUid
      ? ((await getUserByUid(raw.userUid))?.photoURL ?? null)
      : null;
  const person = accountPhoto ? { ...resolved, photoPath: accountPhoto } : resolved;
  const isTeacher = person.type === "teacher";
  const isAcademic = isAcademicProfile(person);
  const teachingList = person.teachingExpertise ?? [];
  const projectsList = person.projectsAndAwards ?? [];
  const booksList = person.books ?? [];
  const manualPublications = [...(person.researchPublications ?? [])].sort(
    (a, b) => b.year - a.year,
  );
  const [papers, projects, achievements, supervisor, researchAreas] = await Promise.all([
    listPapersByAuthor(person.id, 30).catch((err) => {
      console.error("[people/slug] failed to load papers", err);
      return [];
    }),
    showProjects
      ? listProjects(
          isTeacher ? { supervisorId: person.id, limit: 6 } : { studentId: person.id, limit: 6 },
        ).catch((err) => {
          console.error("[people/slug] failed to load projects", err);
          return { items: [], nextCursor: null, hasMore: false };
        })
      : Promise.resolve({ items: [], nextCursor: null, hasMore: false }),
    showAchievements
      ? listAchievementsForPerson(person.id).catch((err) => {
          console.error("[people/slug] failed to load achievements", err);
          return [];
        })
      : Promise.resolve([]),
    person.supervisorPersonId
      ? getPersonById(person.supervisorPersonId).catch((err) => {
          console.error("[people/slug] failed to load supervisor", err);
          return null;
        })
      : Promise.resolve(null),
    person.researchAreaIds.length > 0
      ? getResearchAreasByIds(person.researchAreaIds).catch((err) => {
          console.error("[people/slug] failed to load research areas", err);
          return [];
        })
      : Promise.resolve([]),
  ]);
  const role = personRole(person);
  const subtitle = personSubtitle(person);
  const isStudentProfile = person.type === "student" && !person.leadershipGroup;
  const normalizedSubtitle = subtitle.replace(/\s+/g, " ").trim().toLowerCase();
  const normalizedHeadline = person.headline?.replace(/\s+/g, " ").trim().toLowerCase() ?? "";
  const showHeadline =
    !isStudentProfile && Boolean(normalizedHeadline) && normalizedHeadline !== normalizedSubtitle;
  const areaSlugById = new Map(researchAreas.map((a) => [a.id, a.slug]));
  const researchAreaHref = (id: string | undefined) => {
    const areaSlug = id ? areaSlugById.get(id) : undefined;
    return areaSlug ? `/research/${areaSlug}` : "/research";
  };
  const manualPubKeys = new Set(
    isAcademic ? manualPublications.map((p) => profilePublicationKey(p)) : [],
  );
  const linkedPapers = isAcademic
    ? papers.filter(
        (p) =>
          !manualPubKeys.has(
            profilePublicationKey({ title: p.title, year: p.year, doi: p.doi ?? "" }),
          ),
      )
    : papers;
  const extraLinkedCount = Math.max(
    person.paperCount - (papers.length - linkedPapers.length),
    linkedPapers.length,
  );
  const totalPublications = extraLinkedCount + (isAcademic ? manualPublications.length : 0);
  const hasMoreLabPapers = extraLinkedCount > linkedPapers.length;
  const hasAnyMrslPapers =
    papers.length > 0 ||
    person.paperCount > 0 ||
    (isAcademic && manualPublications.some((p) => p.mrslAffiliated));
  const publicEmailLower = person.publicEmail?.trim().toLowerCase() ?? null;
  const extraEmails = [
    ...new Set(
      (person.contactEmails ?? [])
        .map((e) => e.trim())
        .filter((e) => e && e.toLowerCase() !== publicEmailLower),
    ),
  ];
  const phones = [...new Set((person.contactPhones ?? []).map((p) => p.trim()).filter(Boolean))];
  const externalLinks = PROFILE_LINKS.filter(({ key }) => Boolean(person.links[key]));

  const academicTabs: AcademicProfileTab[] = [];
  if (isAcademic) {
    if (person.bio) {
      academicTabs.push({
        id: "description",
        label: "Description",
        content: <FormattedParagraphs content={person.bio} />,
      });
    }
    if (teachingList.length > 0) {
      academicTabs.push({
        id: "teaching",
        label: "Teaching expertise",
        content: <BulletList items={teachingList} />,
      });
    }
    if (person.researchAreaNames.length > 0 || person.interests.length > 0) {
      academicTabs.push({
        id: "interests",
        label: "Research interests",
        content: (
          <div className="flex max-w-3xl flex-wrap gap-2">
            {person.researchAreaNames.map((n, i) => (
              <Badge key={`area-${n}`} variant="secondary" asChild>
                <Link href={researchAreaHref(person.researchAreaIds[i])}>{n}</Link>
              </Badge>
            ))}
            {person.interests.map((t) => (
              <Badge key={`int-${t}`} variant="outline" className="font-normal">
                {t}
              </Badge>
            ))}
          </div>
        ),
      });
    }
    if (totalPublications > 0) {
      academicTabs.push({
        id: "publications",
        label: "Research publications",
        count: totalPublications,
        content: (
          <div className="flex flex-col gap-6">
            <SectionHeader
              eyebrow="Research publications"
              title={`${totalPublications} publication${totalPublications === 1 ? "" : "s"}`}
              description={
                hasMoreLabPapers
                  ? `Showing the latest ${linkedPapers.length} of ${extraLinkedCount} linked lab papers.`
                  : undefined
              }
              action={
                hasAnyMrslPapers ? (
                  <Link
                    href={`/papers?author=${person.id}`}
                    className="text-primary text-sm font-medium hover:underline"
                  >
                    {hasMoreLabPapers ? "View all linked lab papers" : "Filter MRSL publications"}
                  </Link>
                ) : undefined
              }
            />
            {linkedPapers.length > 0 ? (
              <div className="flex flex-col gap-6">
                {[...new Set(linkedPapers.map((p) => p.year))].map((year) => (
                  <div key={year} className="grid gap-3 md:grid-cols-[80px_1fr] md:gap-6">
                    <h3 className="font-display text-muted-foreground text-xl font-semibold md:pt-4">
                      {year}
                    </h3>
                    <div className="bg-card min-w-0 rounded-xl border px-4">
                      {linkedPapers
                        .filter((p) => p.year === year)
                        .map((p) => (
                          <PaperRow
                            key={p.id}
                            paper={p}
                            highlightPersonId={person.id}
                            highlightName={person.fullName}
                          />
                        ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
            {manualPublications.length > 0 ? (
              <div className="flex flex-col gap-6">
                {linkedPapers.length > 0 ? (
                  <h3 className="text-muted-foreground text-xs font-semibold uppercase tracking-wider">
                    Selected publications
                  </h3>
                ) : null}
                {[...new Set(manualPublications.map((p) => p.year))].map((year) => (
                  <div key={`pub-${year}`} className="grid gap-3 md:grid-cols-[80px_1fr] md:gap-6">
                    <h3 className="font-display text-muted-foreground text-xl font-semibold md:pt-4">
                      {year}
                    </h3>
                    <div className="bg-card min-w-0 divide-y rounded-xl border px-4">
                      {manualPublications
                        .filter((p) => p.year === year)
                        .map((pub, idx) => (
                          <ProfilePublicationRow
                            key={`${year}-${idx}`}
                            pub={pub}
                            highlightName={person.fullName}
                          />
                        ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ),
      });
    }
    // Achievements live in this tab on academic profiles, so they don't repeat under every tab.
    const tabAchievements = showAchievements ? achievements : [];
    if (projectsList.length > 0 || tabAchievements.length > 0) {
      academicTabs.push({
        id: "projects",
        label: "Projects & awards",
        content: (
          <div className="flex flex-col gap-8">
            {projectsList.length > 0 ? <BulletList items={projectsList} /> : null}
            {tabAchievements.length > 0 ? (
              <section className="flex max-w-3xl flex-col gap-4">
                <h3 className="text-muted-foreground text-sm font-semibold uppercase tracking-wide">
                  Achievements
                </h3>
                <AchievementList items={tabAchievements} />
              </section>
            ) : null}
          </div>
        ),
      });
    }
    if (booksList.length > 0) {
      academicTabs.push({
        id: "books",
        label: "Books",
        content: <BulletList items={booksList} />,
      });
    }
    if (person.otherInfo) {
      academicTabs.push({
        id: "others",
        label: "Others",
        content: <FormattedParagraphs content={person.otherInfo} />,
      });
    }
  }

  return (
    <Container className="flex flex-col gap-12 py-10 sm:py-14">
      {raw.visibility === "public" ? (
        <>
          <JsonLd data={buildPersonJsonLd(person)} />
          <JsonLd
            data={buildBreadcrumbJsonLd([
              { name: "Home", path: "/" },
              { name: role.backLabel, path: role.backHref },
              { name: person.fullName, path: `/people/${person.slug}` },
            ])}
          />
        </>
      ) : null}
      {raw.visibility === "hidden" ? (
        <div
          role="status"
          className="bg-muted/60 text-muted-foreground rounded-lg border px-4 py-2.5 text-sm"
        >
          This profile is currently hidden from the public directory. Only you and department staff
          can view this preview.
        </div>
      ) : null}
      <Link
        href={role.backHref}
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> {role.backLabel}
      </Link>

      <header className="grid gap-8 md:grid-cols-[200px_1fr] md:gap-12">
        <div className="bg-surface-2 relative aspect-[4/5] w-40 overflow-hidden rounded-2xl border md:w-full">
          <PersonPhoto person={person} fill rounded="rounded-2xl" sizes="200px" />
        </div>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="eyebrow">{role.label}</span>
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{person.fullName}</h1>
            <p className="text-muted-foreground text-lg">{subtitle}</p>
          </div>
          {showHeadline ? <p className="max-w-2xl text-pretty">{person.headline}</p> : null}
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
            {person.studentId ? (
              <Row label="Student ID">
                <span className="num">{person.studentId}</span>
              </Row>
            ) : null}
            {person.designation ? <Row label="Designation">{person.designation}</Row> : null}
            {person.labRole && LAB_ROLE_LABEL[person.labRole] ? (
              <Row label="Lab position">{LAB_ROLE_LABEL[person.labRole]}</Row>
            ) : null}
            {person.staffId ? (
              <Row label="ID">
                <span className="num">{person.staffId}</span>
              </Row>
            ) : null}
            {person.batch ? (
              <Row label="Batch">
                <span className="num">{person.batch}</span>
              </Row>
            ) : null}
            {supervisor ? (
              <Row label="Supervisor">
                <Link href={`/people/${supervisor.slug}`} className="text-primary hover:underline">
                  {supervisor.fullName}
                </Link>
              </Row>
            ) : null}
            {person.session ? (
              <Row label="Session">
                <span className="num">{person.session}</span>
              </Row>
            ) : null}
            {person.graduationYear ? (
              <Row label={person.type === "alumni" ? "Graduated" : "Expected graduation"}>
                <span className="num">{person.graduationYear}</span>
              </Row>
            ) : null}
            {person.thesisTeam ? (
              <Row label="Thesis team">
                <span className="num">{person.thesisTeam}</span>
              </Row>
            ) : null}
            {person.currentPosition ? <Row label="Position">{person.currentPosition}</Row> : null}
            {person.currentOrganization ? (
              <Row label="Organization">{person.currentOrganization}</Row>
            ) : null}
            {person.country ? <Row label="Country">{person.country}</Row> : null}
            {person.publicEmail ? (
              <Row label="Institutional email">
                <span className="inline-flex items-center gap-1.5 break-all">
                  <Mail className="text-muted-foreground size-3.5 shrink-0" aria-hidden="true" />
                  <EmailLink
                    address={person.publicEmail}
                    className="text-primary hover:underline"
                  />
                </span>
              </Row>
            ) : null}
            {extraEmails.length > 0 ? (
              <Row label={extraEmails.length > 1 ? "Emails" : "Email"}>
                <div className="flex flex-col gap-1">
                  {extraEmails.map((e) => (
                    <span key={e} className="inline-flex items-center gap-1.5 break-all">
                      <Mail
                        className="text-muted-foreground size-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <EmailLink address={e} className="text-primary hover:underline" />
                    </span>
                  ))}
                </div>
              </Row>
            ) : null}
            {phones.length > 0 ? (
              <Row label={phones.length > 1 ? "Phones" : "Phone"}>
                <div className="flex flex-col gap-1">
                  {phones.map((p) => (
                    <a
                      key={p}
                      href={`tel:${p.replace(/\s+/g, "")}`}
                      className="text-primary num inline-flex items-center gap-1.5 hover:underline"
                    >
                      <Phone
                        className="text-muted-foreground size-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      {p}
                    </a>
                  ))}
                </div>
              </Row>
            ) : null}
            {totalPublications > 0 ? (
              <Row label="Publications">
                <span className="num">{totalPublications}</span>
              </Row>
            ) : null}
            {person.projectCount > 0 ? (
              <Row label="Projects">
                <span className="num">{person.projectCount}</span>
              </Row>
            ) : null}
          </dl>
          {person.researchAreaNames.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {person.researchAreaNames.map((n, i) => (
                <Badge key={n} variant="secondary" asChild>
                  <Link href={researchAreaHref(person.researchAreaIds[i])}>{n}</Link>
                </Badge>
              ))}
            </div>
          ) : null}
          {externalLinks.length > 0 || person.cvPath ? (
            <div className="flex flex-wrap items-center gap-2">
              {externalLinks.map(({ key, label, Icon }) => (
                <LinkButton key={key} href={person.links[key]!} icon={Icon} label={label} />
              ))}
              {person.cvPath ? (
                <CvDownloadButton
                  href={cvDownloadHref(person.cvPath, person.slug)}
                  fileName={`${person.slug}-cv.pdf`}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      </header>

      {isAcademic ? (
        <AcademicProfileTabs tabs={academicTabs} />
      ) : (
        <>
          {person.bio ? <TextSection title="About" content={person.bio} /> : null}

          {person.interests.length > 0 ? (
            <section className="grid gap-4 md:grid-cols-[200px_1fr] md:gap-12">
              <h2 className="text-muted-foreground text-sm font-semibold uppercase tracking-wide">
                Interests
              </h2>
              <div className="flex max-w-3xl flex-wrap gap-1.5">
                {person.interests.map((t) => (
                  <Badge key={t} variant="outline" className="font-normal">
                    {t}
                  </Badge>
                ))}
              </div>
            </section>
          ) : null}

          {papers.length > 0 ? (
            <section className="flex flex-col gap-6">
              <SectionHeader
                eyebrow="Publications"
                title={`${papers.length} publication${papers.length === 1 ? "" : "s"}`}
                action={
                  <Link
                    href={`/papers?author=${person.id}`}
                    className="text-primary text-sm font-medium hover:underline"
                  >
                    Filter publications
                  </Link>
                }
              />
              <div className="flex flex-col gap-6">
                {[...new Set(papers.map((p) => p.year))].map((year) => (
                  <div key={year} className="grid gap-3 md:grid-cols-[80px_1fr] md:gap-6">
                    <h3 className="font-display text-muted-foreground text-xl font-semibold md:pt-4">
                      {year}
                    </h3>
                    <div className="bg-card min-w-0 rounded-xl border px-4">
                      {papers
                        .filter((p) => p.year === year)
                        .map((p) => (
                          <PaperRow
                            key={p.id}
                            paper={p}
                            highlightPersonId={person.id}
                            highlightName={person.fullName}
                          />
                        ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </>
      )}

      {showProjects && projects.items.length > 0 ? (
        <section className="flex flex-col gap-6">
          <SectionHeader
            eyebrow="Student work"
            title={isTeacher ? "Supervised projects" : "Projects and theses"}
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {projects.items.map((p) => (
              <ProjectCard key={p.id} project={p} />
            ))}
          </div>
        </section>
      ) : null}

      {!isAcademic && showAchievements && achievements.length > 0 ? (
        <section className="flex flex-col gap-6">
          <SectionHeader eyebrow="Recognition" title="Achievements" />
          <AchievementList items={achievements} />
        </section>
      ) : null}
    </Container>
  );
}

function AchievementList({
  items,
}: {
  items: Awaited<ReturnType<typeof listAchievementsForPerson>>;
}) {
  return (
    <ul className="bg-card rounded-xl border px-5">
      {items.map((a) => (
        <AchievementItem key={a.id} item={a} />
      ))}
    </ul>
  );
}

function FormattedParagraphs({ content }: { content: string }) {
  return (
    <div className="max-w-3xl space-y-4 text-pretty text-[15px] leading-relaxed">
      {content.split(/\n{2,}/).map((para, i) => (
        <p key={i} className="whitespace-pre-line">
          {para}
        </p>
      ))}
    </div>
  );
}

function TextSection({ title, content }: { title: string; content: string }) {
  return (
    <section className="grid gap-4 md:grid-cols-[200px_1fr] md:gap-12">
      <h2 className="text-muted-foreground text-sm font-semibold uppercase tracking-wide">
        {title}
      </h2>
      <FormattedParagraphs content={content} />
    </section>
  );
}

function BulletList({ items }: { items: string[] }) {
  return (
    <ul className="max-w-3xl list-disc space-y-2.5 text-pretty pl-5 text-[15px] leading-relaxed">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}

function ProfilePublicationRow({
  pub,
  highlightName,
}: {
  pub: ProfilePublication;
  highlightName?: string | null;
}) {
  const cleanDoi = pub.doi
    ? pub.doi
        .trim()
        .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "")
        .replace(/^doi:\s*/i, "")
        .trim()
    : "";
  const doiHref = cleanDoi ? `https://doi.org/${encodeURI(cleanDoi)}` : null;
  const safeUrl = pub.url && /^https?:\/\//i.test(pub.url) ? pub.url : null;
  const href = safeUrl || doiHref;
  const tags = pub.tags ?? [];
  const authorNames = Array.isArray(pub.authors)
    ? pub.authors
    : typeof pub.authors === "string" && (pub.authors as string).trim()
      ? (pub.authors as string)
          .split(",")
          .map((a) => a.trim())
          .filter(Boolean)
      : [];

  return (
    <article className="flex flex-col gap-2 py-4">
      <div className="flex flex-col gap-1">
        {href ? (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-primary group inline-flex items-start gap-1.5 text-[15px] font-medium leading-snug"
          >
            <span>{pub.title}</span>
            <ArrowUpRight className="text-muted-foreground group-hover:text-primary mt-0.5 size-4 shrink-0" />
          </a>
        ) : (
          <h4 className="text-[15px] font-medium leading-snug">{pub.title}</h4>
        )}
        {authorNames.length > 0 ? (
          <PaperAuthorList
            authorNames={authorNames}
            highlightName={highlightName}
            className="text-xs"
          />
        ) : null}
        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs">
          {pub.venue ? <span className="text-muted-foreground italic">{pub.venue}</span> : null}
          <Badge
            variant="outline"
            className="num text-[10px] font-semibold uppercase tracking-wider"
          >
            {PROFILE_PUBLICATION_TYPE_LABEL[pub.type] ?? PROFILE_PUBLICATION_TYPE_LABEL.other}
          </Badge>
          <QuartileBadge quartile={pub.quartile} isiQuartile={pub.isiQuartile} />
          {pub.mrslAffiliated ? (
            <Badge
              variant="secondary"
              className="bg-primary/10 text-primary text-[10px] font-semibold uppercase tracking-wider"
            >
              MRSL
            </Badge>
          ) : null}
          {cleanDoi && doiHref ? (
            <a
              href={doiHref}
              target="_blank"
              rel="noopener noreferrer"
              className="num text-primary break-all hover:underline"
            >
              DOI: {cleanDoi}
            </a>
          ) : null}
        </div>
      </div>
      {pub.abstract ? (
        <p className="text-muted-foreground max-w-3xl whitespace-pre-line text-pretty text-sm leading-relaxed">
          {pub.abstract}
        </p>
      ) : null}
      {tags.length > 0 ? (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {tags.map((tag) => (
            <Badge key={tag} variant="secondary" className="text-[11px] font-normal">
              {tag}
            </Badge>
          ))}
        </div>
      ) : null}
    </article>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="break-words font-medium">{children}</dd>
    </div>
  );
}

function cvDownloadHref(url: string, slug: string): string {
  const fileName = `${slug}-cv.pdf`;
  if (url.startsWith("/api/media/") || url.includes("supabase.co/storage/")) {
    const sep = url.includes("?") ? "&" : "?";
    return `${url}${sep}download=${encodeURIComponent(fileName)}`;
  }
  return url;
}

function CvDownloadButton({ href, fileName }: { href: string; fileName: string }) {
  return (
    <Button
      variant="outline"
      size="sm"
      asChild
      className="group/cv press rounded-full border-emerald-200/90 bg-emerald-50 px-3.5 font-medium text-emerald-800 hover:bg-emerald-100 hover:text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-900/60"
    >
      <a href={href} download={fileName}>
        CV
        <Download
          className="ease-out-quart size-4 transition-transform duration-200 group-hover/cv:translate-y-0.5"
          aria-hidden="true"
        />
      </a>
    </Button>
  );
}

function LinkButton({
  href,
  icon: Icon,
  label,
}: {
  href: string;
  icon: (p: { className?: string }) => React.ReactNode;
  label: string;
}) {
  return (
    <Button variant="outline" size="sm" asChild className="group/link press">
      <a href={href} target="_blank" rel="noopener noreferrer">
        <Icon className="ease-out-quart group-hover/link:scale-115 size-4 transition-transform duration-300 group-hover/link:-translate-y-px group-hover/link:-rotate-6" />{" "}
        {label}
      </a>
    </Button>
  );
}
