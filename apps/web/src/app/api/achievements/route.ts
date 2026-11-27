import { achievementKind, pageParams } from "@eee/schemas";

import { listAchievements } from "@/features/achievements/achievements.repo";
import { createListHandler } from "@/lib/api/list-handler";

const query = pageParams.extend({ kind: achievementKind.optional() });

export const GET = createListHandler(query, (p) =>
  listAchievements({ kind: p.kind ?? null, limit: p.limit, cursor: p.cursor ?? null }),
);
