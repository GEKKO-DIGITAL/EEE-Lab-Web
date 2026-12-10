import { z } from "zod";

/** Default stored-file ceiling for covers and registration proofs (SRS §2.1). */
export const MEDIA_MAX_BYTES = 2 * 1024 * 1024;

/** Stored ceiling for directory profile photos. */
export const PERSON_PHOTO_MAX_BYTES = 1 * 1024 * 1024;

/** Stored ceiling for profile CV PDF uploads (stays safely under Vercel's 4.5 MB body limit). */
export const PERSON_CV_MAX_BYTES = 4 * 1024 * 1024;

/** Stored ceiling for gallery album photos. */
export const GALLERY_PHOTO_MAX_BYTES = 4 * 1024 * 1024;

/** Gallery capacity: 3 albums × 15 photos. */
export const GALLERY_MAX_ALBUMS = 3;
export const GALLERY_MAX_PHOTOS_PER_ALBUM = 15;

/** Largest original image accepted before server-side compression. */
export const MEDIA_INTAKE_MAX_BYTES = 15 * 1024 * 1024;

export const MEDIA_KINDS = [
  "event-cover",
  "event-photo",
  "news-cover",
  "project-cover",
  "research-cover",
  "gallery-photo",
  "person-photo",
] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

export const mediaKindSchema = z.enum(MEDIA_KINDS);

/** Per-kind resize bounds and stored-byte ceilings (never upscaled). */
export const MEDIA_LIMITS: Record<MediaKind, { maxEdge: number; maxBytes: number }> = {
  "event-cover": { maxEdge: 1920, maxBytes: MEDIA_MAX_BYTES },
  "event-photo": { maxEdge: 1920, maxBytes: MEDIA_MAX_BYTES },
  "news-cover": { maxEdge: 1920, maxBytes: MEDIA_MAX_BYTES },
  "project-cover": { maxEdge: 1920, maxBytes: MEDIA_MAX_BYTES },
  "research-cover": { maxEdge: 1920, maxBytes: MEDIA_MAX_BYTES },
  "gallery-photo": { maxEdge: 2560, maxBytes: GALLERY_PHOTO_MAX_BYTES },
  "person-photo": { maxEdge: 1024, maxBytes: PERSON_PHOTO_MAX_BYTES },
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

export type CvUploadResult = {
  cvId: string;
  previewUrl: string;
  bytes: number;
  fileName: string;
};
