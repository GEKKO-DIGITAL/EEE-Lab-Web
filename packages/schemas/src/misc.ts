import { z } from "zod";

import { baseDoc, docId, email, isoDate, longText, mediumText, shortText, url } from "./common";
import { roleSchema } from "./user";

/** `messages/{id}` — contact form inbox. */
export const messageSchema = baseDoc.extend({
  name: shortText,
  email,
  subject: shortText,
  body: longText,
  topic: z
    .enum(["general", "admission", "research", "alumni", "press", "other"])
    .default("general"),
  read: z.boolean().default(false),
  archived: z.boolean().default(false),
  handledBy: z.string().nullable().default(null),
  handledAt: isoDate.nullable().default(null),
  ip: z.string().nullable().default(null),
});
export type Message = z.infer<typeof messageSchema>;

export const contactInput = z.object({
  name: z.string().trim().min(2).max(120),
  email,
  subject: z.string().trim().min(3).max(160),
  body: z.string().trim().min(10).max(4000),
  topic: z
    .enum(["general", "admission", "research", "alumni", "press", "other"])
    .default("general"),
  /** Honeypot: must stay empty. */
  website: z.string().max(0).optional(),
});
export type ContactInput = z.infer<typeof contactInput>;

/** `invites/{token}` */
export const inviteSchema = z.object({
  token: z.string().min(16),
  tenantId: z.string(),
  email,
  role: z.enum(["teacher", "admin", "superadmin"]),
  personId: docId.nullable().default(null),
  invitedBy: z.string(),
  invitedByName: z.string(),
  note: mediumText.nullable().default(null),
  expiresAt: isoDate,
  usedAt: isoDate.nullable().default(null),
  usedByUid: z.string().nullable().default(null),
  revokedAt: isoDate.nullable().default(null),
  createdAt: isoDate,
});
export type Invite = z.infer<typeof inviteSchema>;

export const inviteInput = z.object({
  email,
  role: z.enum(["teacher", "admin", "superadmin"]),
  personId: docId.optional().nullable(),
  note: mediumText.optional().or(z.literal("")),
});
export type InviteInput = z.infer<typeof inviteInput>;

/** `auditLogs/{id}` */
export const auditLogSchema = z.object({
  id: z.string(),
  tenantId: z.string(),
  actorUid: z.string(),
  actorName: z.string(),
  actorRole: roleSchema,
  action: z.string().max(80),
  targetType: z.string().max(40),
  targetId: z.string().max(128).nullable(),
  targetLabel: z.string().max(200).nullable(),
  diff: z.record(z.string(), z.unknown()).nullable(),
  ip: z.string().nullable(),
  userAgent: z.string().max(300).nullable(),
  at: isoDate,
  /** Retention deadline; `purgeAuditLogsDaily` deletes entries past it. */
  expiresAt: isoDate,
});
export type AuditLog = z.infer<typeof auditLogSchema>;

/** `stats/public` */
export const publicStatsSchema = z.object({
  students: z.number().int().min(0).default(0),
  alumni: z.number().int().min(0).default(0),
  teachers: z.number().int().min(0).default(0),
  papers: z.number().int().min(0).default(0),
  events: z.number().int().min(0).default(0),
  projects: z.number().int().min(0).default(0),
  researchAreas: z.number().int().min(0).default(0),
  updatedAt: isoDate,
});
export type PublicStats = z.infer<typeof publicStatsSchema>;

export const collaborationScope = z.enum(["national", "international"]);
export type CollaborationScope = z.infer<typeof collaborationScope>;

export const resourceLicenseType = z.enum(["open-source", "licensed", "academic"]);
export type ResourceLicenseType = z.infer<typeof resourceLicenseType>;

export const softwareResourceSchema = z.object({
  name: z.string().trim().min(1).max(80),
  category: z.string().trim().max(60).default(""),
  license: resourceLicenseType.default("open-source"),
  description: z.string().trim().max(260).default(""),
  url: url.optional().or(z.literal("")),
});
export type SoftwareResource = z.infer<typeof softwareResourceSchema>;

export const hardwareResourceSchema = z.object({
  name: z.string().trim().min(1).max(100),
  specs: z.string().trim().max(240).default(""),
  role: z.string().trim().max(160).default(""),
});
export type HardwareResource = z.infer<typeof hardwareResourceSchema>;

export const guideResourceSchema = z.object({
  title: z.string().trim().min(1).max(120),
  category: z.string().trim().max(60).default(""),
  description: z.string().trim().max(240).default(""),
  url: url.optional().or(z.literal("")),
});
export type GuideResource = z.infer<typeof guideResourceSchema>;

/** `settings/site` */
export const siteSettingsSchema = z.object({
  name: z.string().trim().min(2).max(120),
  shortName: z.string().trim().min(1).max(20),
  tagline: z.string().trim().max(160),
  heroTitle: z.string().trim().max(160),
  heroSubtitle: z.string().trim().max(400),
  contactEmail: email,
  contactPhone: z.string().trim().max(40),
  address: z.string().trim().max(300),
  social: z
    .object({
      facebook: url.optional().or(z.literal("")),
      linkedin: url.optional().or(z.literal("")),
      youtube: url.optional().or(z.literal("")),
      twitter: url.optional().or(z.literal("")),
    })
    .default({}),
  /** "About the lab" block on the home page; hidden while `body` is empty. */
  about: z
    .object({
      title: z.string().trim().max(160).default(""),
      body: z.string().trim().max(2000).default(""),
      established: z.string().trim().max(20).default(""),
      tools: z.array(z.string().trim().min(1).max(40)).max(24).default([]),
    })
    .default({ title: "", body: "", established: "", tools: [] }),
  /**
   * Collaborating universities, institutes, laboratories and researchers, split into national
   * and international on the home page. Entries saved before the split have no `scope` and
   * count as international.
   */
  partners: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(120),
        url: url.optional().or(z.literal("")),
        scope: collaborationScope.default("international"),
      }),
    )
    .max(48)
    .default([]),
  /** Prospective student onboarding context shown on /people/students and referenced on /sign-up. */
  onboarding: z
    .object({
      enabled: z.boolean().default(true),
      heading: z.string().trim().max(160).default(""),
      summary: z.string().trim().max(1000).default(""),
      steps: z.array(z.string().trim().min(1).max(200)).max(8).default([]),
      prerequisites: z.array(z.string().trim().min(1).max(80)).max(16).default([]),
    })
    .default({ enabled: true, heading: "", summary: "", steps: [], prerequisites: [] }),
  /** Computational facilities, simulation codes, and shared lab guides shown on /resources. */
  resources: z
    .object({
      intro: z.string().trim().max(600).default(""),
      software: z.array(softwareResourceSchema).max(32).default([]),
      hardware: z.array(hardwareResourceSchema).max(16).default([]),
      guides: z.array(guideResourceSchema).max(24).default([]),
    })
    .default({ intro: "", software: [], hardware: [], guides: [] }),
  features: z
    .object({
      publicSignUp: z.boolean().default(true),
      opportunities: z.boolean().default(true),
      gallery: z.boolean().default(true),
      projectsShowcase: z.boolean().default(true),
    })
    .default({
      publicSignUp: true,
      opportunities: true,
      gallery: true,
      projectsShowcase: true,
    }),
  updatedAt: isoDate.optional(),
  updatedBy: z.string().nullable().optional(),
});
export type SiteSettings = z.infer<typeof siteSettingsSchema>;

/** `searchDocs/{type_id}` */
export const searchDocSchema = z.object({
  id: z.string(),
  tenantId: z.string(),
  type: z.enum([
    "person",
    "paper",
    "event",
    "news",
    "project",
    "research",
    "opportunity",
    "achievement",
  ]),
  refId: z.string(),
  title: z.string(),
  subtitle: z.string().nullable(),
  href: z.string(),
  visibility: z.enum(["public", "members", "staff"]),
  rank: z.number(),
  tokens: z.array(z.string()),
  updatedAt: isoDate,
});
export type SearchDoc = z.infer<typeof searchDocSchema>;

export type SearchHit = Pick<SearchDoc, "type" | "title" | "subtitle" | "href">;

/** `blockedIps/{hash}` — admin-managed IP blocklist entries. */
export const blockedIpSchema = z.object({
  id: z.string().min(16).max(64),
  ip: z.string().trim().min(3).max(64),
  reason: z.string().trim().min(2).max(200),
  blockedBy: z.string().min(1).max(128),
  blockedByName: z.string().trim().max(120).nullable().default(null),
  createdAt: isoDate,
  expiresAt: isoDate.nullable().default(null),
});
export type BlockedIp = z.infer<typeof blockedIpSchema>;

export const blockIpInput = z
  .object({
    ip: z
      .string()
      .trim()
      .min(3, "Enter a valid IPv4 or IPv6 address")
      .max(64)
      .refine((v) => z.ipv4().safeParse(v).success || z.ipv6().safeParse(v).success, {
        message: "Enter a valid IPv4 or IPv6 address",
      }),
    reason: z.string().trim().min(2, "Add a short reason").max(200),
    expiresInHours: z.coerce.number<number>().int().min(0).max(8760).optional().default(0),
  })
  .strict();
export type BlockIpInput = z.infer<typeof blockIpInput>;
