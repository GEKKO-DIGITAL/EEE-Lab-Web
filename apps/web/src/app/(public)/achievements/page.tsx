import { DEFAULT_PAGE_SIZE } from "@eee/schemas";
import type { Metadata } from "next";

import { Container, PageHeader } from "@/components/shared/page-header";
import { listAchievements } from "@/features/achievements/achievements.repo";
import { AchievementsBrowser } from "@/features/achievements/components/achievements-browser";
import { PrerenderedQueryList } from "@/components/shared/prerendered-query-list";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Achievements",
  description:
    "Academic awards, Top 2% Scientist recognitions, grants, fellowships, and competition wins earned by faculty, students, and alumni of MRSL, IIUC.",
  path: "/achievements",
});
export const revalidate = 3600;

export default async function AchievementsPage() {
  const initialPage = await listAchievements({ limit: DEFAULT_PAGE_SIZE });
  return (
    <Container className="flex flex-col gap-8 py-10 sm:py-14" size="lg">
      <PageHeader
        eyebrow="Recognition"
        title="Achievements"
        description="Awards, grants, scholarships and competition results earned by students, alumni and faculty."
      />
      <PrerenderedQueryList>
        <AchievementsBrowser initialPage={initialPage} />
      </PrerenderedQueryList>
    </Container>
  );
}
