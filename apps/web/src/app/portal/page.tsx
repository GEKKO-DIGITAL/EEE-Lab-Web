import { profileKindOf } from "@/components/eee/profile-icon";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, CalendarCheck, FlaskConical, Newspaper, UserRound } from "lucide-react";

import { atLeast, homeFor } from "@eee/rbac";
import { getDhakaYear, isInGraduationGraceWindow } from "@eee/schemas";

import { EventCard } from "@/components/cards/event-card";
import { NewsCard } from "@/components/cards/news-card";
import { PersonChip, personSubtitle } from "@/components/cards/person-card";
import { MultimeterStat } from "@/components/eee/multimeter-stat";
import { EmptyState } from "@/components/shared/empty-state";
import { PortalPageHeader, PortalSection } from "@/components/shared/portal-page";
import { StatusPill } from "@/components/shared/status-pill";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { listEvents, listMyRegistrations } from "@/features/events/events.repo";
import { GraduationBanner } from "@/features/graduation/components/graduation-banner";
import { getGraduationRequest } from "@/features/graduation/graduation.repo";
import { listNews, listPinnedNews } from "@/features/news/news.repo";
import { listOpportunities } from "@/features/opportunities/opportunities.repo";
import { getPersonById, toPublic } from "@/features/people/people.repo";
import { countReviewQueue, listProjects } from "@/features/projects/projects.repo";
import { requireMember } from "@/lib/auth/guards";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Dashboard" };

export default async function PortalDashboard() {
  const user = await requireMember();
  if (atLeast(user.role, "admin")) redirect(homeFor(user.role));

  const isTeacher = user.role === "teacher";
  const [person, upcoming, pinned, news, myProjects, opportunities, reviewQueue] =
    await Promise.all([
      user.personId ? getPersonById(user.personId) : null,
      listEvents({ scope: "upcoming", limit: 3, includeMembersOnly: true }),
      listPinnedNews(user.role, 2),
      listNews({ role: user.role, limit: 4 }),
      user.personId
        ? listProjects(
            isTeacher
              ? { supervisorId: user.personId, status: "all", limit: 50 }
              : { studentId: user.personId, status: "all", limit: 50 },
          )
        : null,
      listOpportunities({ limit: 3 }),
      isTeacher ? countReviewQueue(user.personId) : 0,
    ]);
  const registered = await listMyRegistrations(
    user.uid,
    upcoming.items.map((e) => e.id),
  );
  const publicPerson = person ? await toPublic(person) : null;
  const showGraduationBanner =
    user.role === "student" && person !== null && isInGraduationGraceWindow(person);
  const graduationRequest =
    showGraduationBanner && person ? await getGraduationRequest(person.id) : null;
  const currentYear = getDhakaYear();
  const firstName = user.displayName.split(" ")[0] ?? user.displayName;
  const newsItems = [
    ...pinned,
    ...news.items.filter((n) => !pinned.some((p) => p.id === n.id)),
  ].slice(0, 4);
  const projectCount = myProjects?.items.length ?? 0;
  const liveProjects = myProjects?.items.filter((p) => p.status === "published").length ?? 0;

  return (
    <div className="flex flex-col gap-8">
      <PortalPageHeader
        title={`${greeting()}, ${firstName}`}
        description={
          publicPerson
            ? "Here's what's new in the department."
            : "Your account is approved. Link your profile to appear in the directory."
        }
        action={
          <Button variant="outline" size="sm" asChild>
            <Link href="/portal/profile">
              <UserRound className="size-4" /> My profile
            </Link>
          </Button>
        }
      />

      {showGraduationBanner && person?.graduationYear ? (
        <GraduationBanner
          graduationYear={person.graduationYear}
          currentYear={currentYear}
          request={
            graduationRequest
              ? {
                  kind: graduationRequest.kind,
                  status: graduationRequest.status,
                  currentGraduationYear: graduationRequest.currentGraduationYear,
                  finalSemester: graduationRequest.finalSemester,
                  thesisTitle: graduationRequest.thesisTitle,
                  requestedGraduationYear: graduationRequest.requestedGraduationYear,
                  reviewNote: graduationRequest.reviewNote,
                  createdAt: graduationRequest.createdAt,
                }
              : null
          }
        />
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MultimeterStat
          label="Upcoming events"
          value={upcoming.items.length}
          hint={`${registered.size} registered`}
        />
        <MultimeterStat
          label={isTeacher ? "Supervised projects" : "My projects"}
          value={projectCount}
          hint={`${liveProjects} published`}
        />
        {isTeacher ? (
          <MultimeterStat
            label="Awaiting review"
            value={reviewQueue}
            hint="Student submissions"
            tone={reviewQueue > 0 ? "copper" : "default"}
          />
        ) : (
          <MultimeterStat
            label="Open opportunities"
            value={opportunities.items.length}
            hint="Jobs, internships, calls"
          />
        )}
        <MultimeterStat label="Unread notices" value={newsItems.length} hint="Last 30 days" />
      </div>

      <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr]">
        <div className="flex flex-col gap-8">
          <PortalSection
            title="Upcoming events"
            action={
              <Link
                href="/portal/events"
                className="text-primary inline-flex items-center gap-1 text-xs font-medium hover:underline"
              >
                All events <ArrowRight className="size-3" />
              </Link>
            }
          >
            {upcoming.items.length === 0 ? (
              <EmptyState
                icon={CalendarCheck}
                title="Nothing scheduled"
                description="New events appear here as soon as they're published."
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {upcoming.items.map((e) => (
                  <EventCard
                    key={e.id}
                    event={e}
                    href={`/portal/events/${e.slug}`}
                    registered={registered.has(e.id)}
                  />
                ))}
              </div>
            )}
          </PortalSection>

          <PortalSection
            title={isTeacher ? "Recent supervised projects" : "My projects"}
            action={
              <Link
                href={isTeacher ? "/portal/teach/reviews" : "/portal/projects"}
                className="text-primary inline-flex items-center gap-1 text-xs font-medium hover:underline"
              >
                {isTeacher ? "Review queue" : "Manage"} <ArrowRight className="size-3" />
              </Link>
            }
          >
            {!myProjects || myProjects.items.length === 0 ? (
              <EmptyState
                icon={FlaskConical}
                title={isTeacher ? "No supervised projects yet" : "No projects yet"}
                description={
                  isTeacher
                    ? "Projects students submit under your name will show here."
                    : "Submit a thesis or project to get it reviewed and published."
                }
                action={
                  isTeacher ? null : (
                    <Button size="sm" asChild>
                      <Link href="/portal/projects/new">Submit a project</Link>
                    </Button>
                  )
                }
              />
            ) : (
              <Card>
                <CardContent className="divide-y p-0">
                  {myProjects.items.slice(0, 5).map((p) => (
                    <Link
                      key={p.id}
                      href={
                        isTeacher ? `/portal/teach/reviews/${p.id}` : `/portal/projects/${p.id}`
                      }
                      className="hover:bg-accent/50 flex items-center gap-3 px-4 py-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{p.title}</p>
                        <p className="text-muted-foreground text-xs">
                          {p.type} · {p.year}
                        </p>
                      </div>
                      <StatusPill status={p.status} />
                    </Link>
                  ))}
                </CardContent>
              </Card>
            )}
          </PortalSection>
        </div>

        <div className="flex flex-col gap-8">
          {publicPerson ? (
            <PortalSection title="Your public profile">
              <Card>
                <CardContent className="flex flex-col gap-3 p-4">
                  <PersonChip
                    name={publicPerson.fullName}
                    slug={publicPerson.slug}
                    kind={profileKindOf(publicPerson.type)}
                    sub={personSubtitle(publicPerson)}
                  />
                  <p className="text-muted-foreground text-xs">
                    Visible to{" "}
                    {person?.visibility === "public"
                      ? "everyone"
                      : person?.visibility === "members"
                        ? "members only"
                        : "nobody"}{" "}
                    · updated {formatDate(person!.updatedAt)}
                  </p>
                  <Button variant="outline" size="sm" asChild>
                    <Link href="/portal/profile">Edit profile</Link>
                  </Button>
                </CardContent>
              </Card>
            </PortalSection>
          ) : null}
          <PortalSection
            title="News & notices"
            action={
              <Link
                href="/portal/news"
                className="text-primary inline-flex items-center gap-1 text-xs font-medium hover:underline"
              >
                All <ArrowRight className="size-3" />
              </Link>
            }
          >
            {newsItems.length === 0 ? (
              <EmptyState icon={Newspaper} title="No notices" />
            ) : (
              <div className="flex flex-col gap-3">
                {newsItems.map((n) => (
                  <NewsCard key={n.id} item={n} compact href={`/portal/news/${n.slug}`} />
                ))}
              </div>
            )}
          </PortalSection>
        </div>
      </div>
    </div>
  );
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}
