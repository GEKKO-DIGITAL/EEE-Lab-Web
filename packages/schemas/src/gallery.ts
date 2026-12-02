import { z } from "zod";

import { baseDoc, isoDate, mediumText, publishStatus, slug, storagePath } from "./common";
//test
/** `galleryAlbums/{id}` */
export const galleryAlbumSchema = baseDoc.extend({
  slug,
  title: z.string().trim().min(2).max(160),
  description: mediumText.nullable().default(null),
  coverPath: storagePath.nullable().default(null),
  takenAt: isoDate.nullable().default(null),
  photoCount: z.number().int().min(0).default(0),
  status: publishStatus.default("published"),
});
export type GalleryAlbum = z.infer<typeof galleryAlbumSchema>;

/** `galleryAlbums/{id}/photos/{id}` */
export const galleryPhotoSchema = z.object({
  id: z.string(),
  path: storagePath,
  caption: z.string().trim().max(300).nullable().default(null),
  width: z.number().int().min(1),
  height: z.number().int().min(1),
  order: z.number().int().default(0),
  createdAt: isoDate,
});
export type GalleryPhoto = z.infer<typeof galleryPhotoSchema>;

export const galleryAlbumInput = z.object({
  title: z.string().trim().min(2).max(160),
  description: mediumText.optional().or(z.literal("")),
  takenAt: isoDate.optional().nullable(),
});
export type GalleryAlbumInput = z.infer<typeof galleryAlbumInput>;

export type GalleryAlbumPublic = Omit<GalleryAlbum, "tenantId" | "createdBy" | "coverPath"> & {
  coverUrl: string | null;
};
export type GalleryPhotoPublic = Omit<GalleryPhoto, "path"> & { url: string };
