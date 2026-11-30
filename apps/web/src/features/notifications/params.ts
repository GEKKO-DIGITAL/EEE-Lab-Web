import { parseAsStringLiteral } from "nuqs";

export const NOTIFICATION_FILTER_VALUES = [
  "all",
  "news",
  "event",
  "project",
  "opportunity",
  "graduation",
  "paper",
  "achievement",
  "account",
  "system",
] as const;

export type NotificationFilterValue = (typeof NOTIFICATION_FILTER_VALUES)[number];

export const notificationCategoryParser = parseAsStringLiteral(
  NOTIFICATION_FILTER_VALUES,
).withDefault("all");
