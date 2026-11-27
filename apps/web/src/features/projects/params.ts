import { z } from "zod";

import { pageParams, projectType } from "@eee/schemas";

export const projectsListQuery = pageParams.extend({
  type: projectType.optional(),
  year: z.coerce.number().int().min(1950).max(2100).optional(),
  area: z.string().max(64).optional(),
});
export type ProjectsListQuery = z.infer<typeof projectsListQuery>;
