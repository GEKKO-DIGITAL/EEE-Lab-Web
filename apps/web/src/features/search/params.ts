import { z } from "zod";

import { SEARCH_DOC_TYPES, type SearchDocType } from "@eee/search";

export const searchQuery = z.object({
  q: z.string().trim().min(2).max(80),
  type: z.enum(SEARCH_DOC_TYPES).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type SearchQuery = z.infer<typeof searchQuery>;

export const SEARCH_TYPE_LABEL: Record<SearchDocType, string> = {
  person: "People",
  paper: "Papers",
  event: "Events",
  news: "News",
  project: "Projects",
  research: "Research areas",
  opportunity: "Opportunities",
  achievement: "Achievements",
};
