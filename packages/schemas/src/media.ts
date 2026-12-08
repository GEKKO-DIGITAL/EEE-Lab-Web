import { z } from "zod";

/** Strict stored-file ceiling across every uploaded image and registration proof (SRS §2.1). */
export const MEDIA_MAX_BYTES = 2 * 1024 * 1024;

/** Largest original image accepted before server-side compression. */
export const MEDIA_INTAKE_MAX_BYTES = 15 * 1024 * 1024;

export const MEDIA_KINDS = [
  "event-cover",
  "news-cover",
  "project-cover",
  "research-cover",
  "gallery-photo",
  "person-photo",
] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

export const mediaKindSchema = z.enum(MEDIA_KINDS);

/** Per-kind resize bounds (max long edge in pixels, never upscaled). */
export const MEDIA_LIMITS: Record<MediaKind, { maxEdge: number }> = {
  "event-cover": { maxEdge: 1920 },
  "news-cover": { maxEdge: 1920 },
  "project-cover": { maxEdge: 1920 },
  "research-cover": { maxEdge: 1920 },
  "gallery-photo": { maxEdge: 2560 },
  "person-photo": { maxEdge: 1024 },
};

/** Max long edge for private registration proof images (high enough to read an ID card). */
export const PROOF_MAX_EDGE = 2000;

/** Opaque media identifier held by the browser; full storage paths stay server-only. */
export const mediaIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{10,32}$/, "Invalid uploaded image reference");
export type MediaId = z.infer<typeof mediaIdSchema>;

export const mediaUploadInput = z.object({ kind: mediaKindSchema }).strict();
export type MediaUploadInput = z.infer<typeof mediaUploadInput>;

export type MediaUploadResult = {
  mediaId: string;
  previewUrl: string;
  width: number;
  height: number;
  bytes: number;
};
