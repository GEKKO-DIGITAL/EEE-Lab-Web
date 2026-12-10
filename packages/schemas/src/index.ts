export * from "./common";
export * from "./graduation";
export * from "./graduation-runner";
export * from "./media";
export * from "./notification";
export * from "./pagination";
export * from "./user";
export * from "./person";
export * from "./supervisor-request";
export * from "./paper";
export * from "./event";
export * from "./news";
export * from "./research-area";
export * from "./project";
export * from "./achievement";
export * from "./gallery";
export * from "./opportunity";
export * from "./misc";

/** Firestore collection names in one place. */
export const COLLECTIONS = {
  users: "users",
  people: "people",
  graduationRequests: "graduationRequests",
  supervisorRequests: "supervisorRequests",
  papers: "papers",
  events: "events",
  news: "news",
  researchAreas: "researchAreas",
  projects: "projects",
  achievements: "achievements",
  galleryAlbums: "galleryAlbums",
  opportunities: "opportunities",
  messages: "messages",
  invites: "invites",
  auditLogs: "auditLogs",
  stats: "stats",
  settings: "settings",
  searchDocs: "searchDocs",
  userNotifications: "userNotifications",
  broadcastNotifications: "broadcastNotifications",
  notificationState: "notificationState",
  blockedIps: "blockedIps",
  mediaUploads: "mediaUploads",
  otpCodes: "otpCodes",
} as const;
export type CollectionName = (typeof COLLECTIONS)[keyof typeof COLLECTIONS];
