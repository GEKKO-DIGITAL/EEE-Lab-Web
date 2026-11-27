import { pageParams, type GalleryAlbumPublic } from "@eee/schemas";

import { listAlbums } from "@/features/gallery/gallery.repo";
import { createAdminListHandler } from "@/lib/api/admin-list-handler";

export type AlbumAdminRow = Pick<
  GalleryAlbumPublic,
  "id" | "slug" | "title" | "takenAt" | "photoCount" | "status" | "coverUrl" | "updatedAt"
>;

export const GET = createAdminListHandler("gallery:manage", pageParams, async (p) => {
  const page = await listAlbums({ includeDrafts: true, limit: p.limit, cursor: p.cursor ?? null });
  const items: AlbumAdminRow[] = page.items.map((a) => ({
    id: a.id,
    slug: a.slug,
    title: a.title,
    takenAt: a.takenAt,
    photoCount: a.photoCount,
    status: a.status,
    coverUrl: a.coverUrl,
    updatedAt: a.updatedAt,
  }));
  return { ...page, items };
});
