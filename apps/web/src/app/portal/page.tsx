import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Check, Circle, Newspaper, UserRound } from "lucide-react";

import { atLeast, homeFor } from "@eee/rbac";
import type { Person } from "@eee/schemas";

import { NewsCard } from "@/components/cards/news-card";
import { PersonChip, personSubtitle } from "@/components/cards/person-card";
import { profileKindOf } from "@/components/eee/profile-icon";
import { EmptyState } from "@/components/shared/empty-state";
import { PortalPageHeader, PortalSection } from "@/components/shared/portal-page";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { listNews, listPinnedNews } from "@/features/news/news.repo";
import { getPersonById, toPublic } from "@/features/people/people.repo";
import { requireMember } from "@/lib/auth/guards";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Dashboard" };

const SUPERVISOR_NAME: Record<string, string> = {
  dmzh: "Dr. Md. Zahid Hasan",
  mrz: "Md. Rasheduzzaman",
};

/** What a complete lab profile has: the checklist that drives "keep your info up to date". */
function checklist(p: Person) {
  const items: Array<[string, boolean]> = [
    ["Headline", Boolean(p.headline)],
    ["Short bio", Boolean(p.bio)],
    ["Research interests", p.interests.length > 0],
    ["Links (Scholar, LinkedIn, GitHub)", Object.values(p.links ?? {}).some(Boolean)],
  ];
  if (p.type === "alumni") {
    items.push(["Current position", Boolean(p.currentPosition)]);
    items.push(["Current organization", Boolean(p.currentOrganization)]);
  }
  return items;
}

export default async function PortalDashboard() {
  const user = await requireMember();
  if (atLeast(user.role, "admin")) redirect(homeFor(user.role));

  const [person, pinned, news] = await Promise.all([
    user.personId ? getPersonById(user.personId) : null,
    listPinnedNews(user.role, 2),
    listNews({ role: user.role, limit: 4 }),
  ]);
  const publicPerson = person ? await toPublic(person) : null;
  const firstName = user.displayName.split(" ")[0] ?? user.displayName;
  const newsItems = [
    ...pinned,
    ...news.items.filter((n) => !pinned.some((p) => p.id === n.id)),
  ].slice(0, 4);
  const steps = person ? checklist(person) : [];
  const done = steps.filter(([, ok]) => ok).length;

  return (
    <div className="flex flex-col gap-8">
      <PortalPageHeader
        title={`${greeting()}, ${firstName}`}
        description={
          publicPerson
            ? "Keep your profile current. It is what visitors see on the lab website."
            : "Your account is approved. An admin will link it to your lab profile."
        }
        action={
          <Button variant="outline" size="sm" asChild>
            <Link href="/portal/profile">
              <UserRound className="size-4" /> Edit my profile
            </Link>
          </Button>
        }
      />

      <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr]">
        <div className="flex flex-col gap-8">
          {person && publicPerson ? (
            <PortalSection title="Your public profile">
              <Card>
                <CardContent className="flex flex-col gap-4 p-5">
                  <Link
                    href="/portal/profile"
                    className="hover:bg-accent/50 -m-1.5 rounded-lg p-1.5 transition-colors"
                  >
                    <PersonChip
                      name={publicPerson.fullName}
                      kind={profileKindOf(publicPerson.type)}
                      photoPath={publicPerson.photoPath}
                      sub={personSubtitle(publicPerson)}
                    />
                  </Link>
                  <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                    {person.batch ? (
                      <div>
                        <dt className="text-muted-foreground text-xs">Batch</dt>
                        <dd>{person.batch}</dd>
                      </div>
                    ) : null}
                    {person.supervisorKey && SUPERVISOR_NAME[person.supervisorKey] ? (
                      <div>
                        <dt className="text-muted-foreground text-xs">Supervisor</dt>
                        <dd>{SUPERVISOR_NAME[person.supervisorKey]}</dd>
                      </div>
                    ) : null}
                    {person.thesisTeam ? (
                      <div>
                        <dt className="text-muted-foreground text-xs">Thesis team</dt>
                        <dd>Team {person.thesisTeam}</dd>
                      </div>
                    ) : null}
                    {person.country ? (
                      <div>
                        <dt className="text-muted-foreground text-xs">Country</dt>
                        <dd>{person.country}</dd>
                      </div>
                    ) : null}
                  </dl>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                    <p className="text-muted-foreground text-xs">
                      Visible to{" "}
                      {person.visibility === "public"
                        ? "everyone"
                        : person.visibility === "members"
                          ? "members only"
                          : "nobody"}{" "}
                      · updated {formatDate(person.updatedAt)}
                    </p>
                    <div className="flex items-center gap-2">
                      <Button variant="outline" size="sm" asChild>
                        <Link href="/portal/profile">Edit profile</Link>
                      </Button>
                      <Button variant="ghost" size="sm" asChild>
                        <Link href={`/people/${publicPerson.slug}`}>
                          {person.visibility === "hidden" ? "Preview page" : "Public page"}
                        </Link>
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </PortalSection>
          ) : null}

          {person ? (
            <PortalSection title={`Profile completeness · ${done} of ${steps.length}`}>
              <Card>
                <CardContent className="flex flex-col gap-3 p-5">
                  <div
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={steps.length}
                    aria-valuenow={done}
                    className="bg-muted h-2 overflow-hidden rounded-full"
                  >
                    <div
                      className="bg-primary h-full rounded-full transition-[width]"
                      style={{ width: `${steps.length ? (done / steps.length) * 100 : 0}%` }}
                    />
                  </div>
                  <ul className="grid gap-2 text-sm sm:grid-cols-2">
                    {steps.map(([label, ok]) => (
                      <li key={label} className="flex items-center gap-2">
                        {ok ? (
                          <Check className="text-success size-4" aria-hidden="true" />
                        ) : (
                          <Circle className="text-muted-foreground size-4" aria-hidden="true" />
                        )}
                        <span className={ok ? "text-muted-foreground" : ""}>{label}</span>
                        <span className="sr-only">{ok ? "done" : "missing"}</span>
                      </li>
                    ))}
                  </ul>
                  {done < steps.length ? (
                    <Button size="sm" asChild className="w-fit">
                      <Link href="/portal/profile">
                        Complete my profile <ArrowRight className="size-4" />
                      </Link>
                    </Button>
                  ) : null}
                </CardContent>
              </Card>
            </PortalSection>
          ) : null}
        </div>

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
  );
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}
