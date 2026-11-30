import { z } from "zod";

import { graduationRequestStatus, pageParams } from "@eee/schemas";

export const GRADUATION_LIST_STATUSES = [
  "pending",
  "reviewed",
  ...graduationRequestStatus.options.filter((s) => s !== "pending"),
] as const;
export type GraduationListStatus = (typeof GRADUATION_LIST_STATUSES)[number];

export const graduationListParams = pageParams.extend({
  status: z.enum(GRADUATION_LIST_STATUSES).default("pending"),
});
export type GraduationListParams = z.infer<typeof graduationListParams>;
