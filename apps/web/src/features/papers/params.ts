import { z } from "zod";

import { pageParams, paperType } from "@eee/schemas";

export const papersListQuery = pageParams.extend({
  year: z.coerce.number().int().min(1950).max(2100).optional(),
  type: paperType.optional(),
  area: z.string().max(64).optional(),
  author: z.string().max(64).optional(),
  q: z.string().max(120).optional(),
});
export type PapersListQuery = z.infer<typeof papersListQuery>;
