import type { z } from "zod";

import { newsAudience, newsKind, pageParams } from "@eee/schemas";

export const newsListQuery = pageParams.extend({
  kind: newsKind.optional(),
  audience: newsAudience.optional(),
});
export type NewsListQuery = z.infer<typeof newsListQuery>;
