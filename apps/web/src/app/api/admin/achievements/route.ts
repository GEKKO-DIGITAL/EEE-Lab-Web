import { achievementKind, pageParams, type AchievementPublic } from "@eee/schemas";

import { listAchievements } from "@/features/achievements/achievements.repo";
import { createAdminListHandler } from "@/lib/api/admin-list-handler";

const query = pageParams.extend({ kind: achievementKind.optional().nullable() });

export type AchievementAdminRow = Pick<
  AchievementPublic,
  | "id"
  | "title"
  | "kind"
  | "year"
  | "awardedBy"
  | "recipients"
  | "status"
  | "featured"
  | "updatedAt"
>;

export const GET = createAdminListHandler("achievements:manage", query, async (p) => {
  const page = await listAchievements({
    kind: p.kind ?? null,
    includeDrafts: true,
    limit: p.limit,
    cursor: p.cursor ?? null,
  });
  const items: AchievementAdminRow[] = page.items.map((a) => ({
    id: a.id,
    title: a.title,
    kind: a.kind,
    year: a.year,
    awardedBy: a.awardedBy,
    recipients: a.recipients,
    status: a.status,
    featured: a.featured,
    updatedAt: a.updatedAt,
  }));
  return { ...page, items };
});
