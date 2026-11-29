import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { StatusPill } from "@/components/shared/status-pill";
import { Button } from "@/components/ui/button";
import { AlbumEditor } from "@/features/gallery/components/album-editor";
import { getAlbum, listPhotosForEditor } from "@/features/gallery/gallery.repo";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Album" };

export default async function AdminAlbumPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("gallery:manage");
  const { id } = await params;
  const album = await getAlbum(id);
  if (!album) notFound();
  const { photos, coverPhotoId } = await listPhotosForEditor(album.id, album.coverPath);
  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/portal/admin/gallery"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> Gallery
      </Link>
      <PortalPageHeader
        title={album.title}
        description={`${album.photoCount} photos`}
        action={
          <div className="flex items-center gap-2">
            <StatusPill status={album.status} />
            {album.status === "published" ? (
              <Button variant="outline" size="sm" asChild>
                <Link href={`/gallery/${album.slug}`} target="_blank">
                  <ExternalLink className="size-4" /> View
                </Link>
              </Button>
            ) : null}
          </div>
        }
      />
      <AlbumEditor
        album={{
          id: album.id,
          title: album.title,
          description: album.description,
          takenAt: album.takenAt,
          status: album.status,
          coverPhotoId,
        }}
        photos={photos}
      />
    </div>
  );
}
