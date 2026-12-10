"use client";

import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ImagePlus, Loader2, Pencil, Star, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";

import {
  GALLERY_MAX_PHOTOS_PER_ALBUM,
  GALLERY_PHOTO_MAX_BYTES,
  MEDIA_INTAKE_MAX_BYTES,
  type GalleryPhotoPublic,
  type MediaUploadResult,
} from "@eee/schemas";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  addPhotoAction,
  removePhotoAction,
  reorderPhotosAction,
  updatePhotoAction,
} from "@/features/gallery/actions";
import { AlbumDialog } from "@/features/gallery/components/gallery-admin";
import { uploadFile } from "@/lib/uploads";
import { cn } from "@/lib/utils";

type Album = {
  id: string;
  title: string;
  description: string | null;
  takenAt: string | null;
  status: string;
  coverPhotoId: string | null;
};

export function AlbumEditor({ album, photos }: { album: Album; photos: GalleryPhotoPublic[] }) {
  const router = useRouter();
  const fileInputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState(false);
  const [caption, setCaption] = useState("");
  const [captionEdit, setCaptionEdit] = useState<{
    photo: GalleryPhotoPublic;
    value: string;
  } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [uploadState, setUploadState] = useState<{ current: number; total: number } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  async function uploadFiles(files: FileList | null) {
    if (!files || files.length === 0 || uploadState) return;
    const slotsLeft = GALLERY_MAX_PHOTOS_PER_ALBUM - photos.length;
    if (slotsLeft <= 0) {
      setUploadError(
        `This album already has ${GALLERY_MAX_PHOTOS_PER_ALBUM} photos. Remove one before adding another.`,
      );
      return;
    }
    const list = Array.from(files).slice(0, slotsLeft);
    if (files.length > slotsLeft) {
      setUploadError(
        `Only ${slotsLeft} more photo${slotsLeft === 1 ? "" : "s"} can be added (max ${GALLERY_MAX_PHOTOS_PER_ALBUM} per album). Extra files were skipped.`,
      );
    } else {
      setUploadError(null);
    }
    let added = 0;

    for (let i = 0; i < list.length; i++) {
      const file = list[i]!;
      setUploadState({ current: i + 1, total: list.length });
      if (file.size > MEDIA_INTAKE_MAX_BYTES) {
        setUploadError(`${file.name} is larger than 15 MB. Skipped.`);
        continue;
      }
      const uploaded = await uploadFile<MediaUploadResult>(
        "/api/uploads/image?kind=gallery-photo",
        file,
        "We couldn't upload that photo. Check your connection and try again.",
      );
      if (!uploaded.ok) {
        setUploadError(uploaded.error);
        continue;
      }
      const saved = await addPhotoAction({
        albumId: album.id,
        mediaId: uploaded.data.mediaId,
        caption: list.length === 1 && caption.trim() ? caption.trim() : undefined,
      });
      if (saved.ok) {
        added++;
      } else {
        setUploadError(saved.error.description);
      }
    }

    setUploadState(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (added > 0) {
      toast.success(added === 1 ? "Photo uploaded" : `${added} photos uploaded`);
      if (list.length === 1) setCaption("");
      router.refresh();
    }
  }

  async function move(index: number, dir: -1 | 1) {
    if (busy) return;
    const next = [...photos];
    const target = index + dir;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target]!, next[index]!];
    setBusy(next[target]!.id);
    try {
      const res = await reorderPhotosAction({ albumId: album.id, order: next.map((p) => p.id) });
      if (res.ok) router.refresh();
      else toast.error(res.error.title, { description: res.error.description });
    } catch {
      toast.error("Could not reorder photos", { description: "Please try again." });
    } finally {
      setBusy(null);
    }
  }

  async function remove(id: string) {
    if (busy) return;
    setBusy(id);
    try {
      const res = await removePhotoAction({ albumId: album.id, photoId: id });
      if (res.ok) {
        toast.success("Photo removed");
        router.refresh();
      } else toast.error(res.error.title, { description: res.error.description });
    } catch {
      toast.error("Could not remove photo", { description: "Please try again." });
    } finally {
      setBusy(null);
    }
  }

  async function setCover(id: string) {
    if (busy) return;
    setBusy(id);
    try {
      const res = await updatePhotoAction({ albumId: album.id, photoId: id, cover: true });
      if (res.ok) {
        toast.success("Cover updated");
        router.refresh();
      } else toast.error(res.error.title, { description: res.error.description });
    } catch {
      toast.error("Could not update cover", { description: "Please try again." });
    } finally {
      setBusy(null);
    }
  }

  function openCaptionEdit(p: GalleryPhotoPublic) {
    setCaptionEdit({ photo: p, value: p.caption ?? "" });
  }

  async function saveCaptionEdit() {
    if (!captionEdit || busy) return;
    const { photo, value } = captionEdit;
    setBusy(photo.id);
    try {
      const res = await updatePhotoAction({
        albumId: album.id,
        photoId: photo.id,
        caption: value.trim(),
      });
      if (res.ok) {
        setCaptionEdit(null);
        toast.success("Caption updated");
        router.refresh();
      } else {
        toast.error(res.error.title, { description: res.error.description });
      }
    } catch {
      toast.error("Could not update caption", { description: "Please try again." });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="flex flex-col gap-4">
        {photos.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
              <ImagePlus className="text-muted-foreground size-6" />
              <p className="text-sm font-medium">No photos yet</p>
              <p className="text-muted-foreground text-xs">
                Upload photos from the panel on the right. The first photo becomes the cover.
              </p>
            </CardContent>
          </Card>
        ) : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
            {photos.map((p, i) => (
              <li
                key={p.id}
                className={cn(
                  "bg-muted group relative overflow-hidden rounded-lg border",
                  busy === p.id && "opacity-60",
                )}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={p.url}
                  alt={p.caption ?? ""}
                  className="aspect-[4/3] w-full object-cover"
                  loading="lazy"
                />
                {album.coverPhotoId === p.id ? (
                  <span className="bg-background/90 absolute left-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
                    Cover
                  </span>
                ) : null}
                <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-gradient-to-t from-black/70 to-transparent p-2 opacity-100 transition-opacity sm:opacity-0 sm:focus-within:opacity-100 sm:group-hover:opacity-100">
                  <div className="flex gap-0.5">
                    <Button
                      size="icon-xs"
                      variant="secondary"
                      onClick={() => void move(i, -1)}
                      disabled={i === 0 || busy !== null}
                      aria-label="Move earlier"
                    >
                      <ArrowUp className="size-3" />
                    </Button>
                    <Button
                      size="icon-xs"
                      variant="secondary"
                      onClick={() => void move(i, 1)}
                      disabled={i === photos.length - 1 || busy !== null}
                      aria-label="Move later"
                    >
                      <ArrowDown className="size-3" />
                    </Button>
                  </div>
                  <div className="flex gap-0.5">
                    <Button
                      size="icon-xs"
                      variant="secondary"
                      onClick={() => void setCover(p.id)}
                      disabled={busy !== null}
                      aria-label="Use as cover"
                    >
                      <Star className="size-3" />
                    </Button>
                    <Button
                      size="icon-xs"
                      variant="secondary"
                      onClick={() => openCaptionEdit(p)}
                      disabled={busy !== null}
                      aria-label="Edit caption"
                    >
                      <Pencil className="size-3" />
                    </Button>
                    <Button
                      size="icon-xs"
                      variant="destructive"
                      onClick={() => void remove(p.id)}
                      disabled={busy !== null}
                      aria-label="Remove"
                    >
                      <Trash2 className="size-3" />
                    </Button>
                  </div>
                </div>
                {p.caption ? (
                  <p className="text-muted-foreground truncate px-2 py-1.5 text-xs">{p.caption}</p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      <aside className="flex h-fit flex-col gap-4 lg:sticky lg:top-24">
        <Card>
          <CardContent className="flex flex-col gap-3 p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Album details</h2>
              <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
                <Pencil className="size-4" /> Edit
              </Button>
            </div>
            <p className="text-sm">{album.title}</p>
            {album.description ? (
              <p className="text-muted-foreground text-xs">{album.description}</p>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-col gap-3 p-4">
            <h2 className="text-sm font-semibold">Upload photos</h2>
            <p className="num text-muted-foreground text-xs">
              {photos.length} / {GALLERY_MAX_PHOTOS_PER_ALBUM} photos in this album
            </p>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="photo-caption">
                Caption{" "}
                <span className="text-muted-foreground font-normal">(optional, single photo)</span>
              </Label>
              <Input
                id="photo-caption"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                maxLength={300}
                placeholder="Lab demonstration"
                disabled={uploadState !== null || photos.length >= GALLERY_MAX_PHOTOS_PER_ALBUM}
              />
            </div>
            <input
              id={fileInputId}
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              disabled={uploadState !== null || photos.length >= GALLERY_MAX_PHOTOS_PER_ALBUM}
              className="sr-only"
              onChange={(e) => void uploadFiles(e.target.files)}
            />
            {uploadState ? (
              <div role="status" aria-live="polite" className="flex flex-col gap-2">
                <Skeleton className="aspect-[4/3] w-full rounded-md" />
                <p className="num text-muted-foreground text-xs">
                  Optimising {uploadState.current} of {uploadState.total}…
                </p>
              </div>
            ) : (
              <Button
                type="button"
                className="press"
                disabled={photos.length >= GALLERY_MAX_PHOTOS_PER_ALBUM}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="size-4" /> Choose photos
              </Button>
            )}
            <Label htmlFor={fileInputId} className="text-muted-foreground text-xs font-normal">
              JPG, PNG or WebP under {Math.round(GALLERY_PHOTO_MAX_BYTES / (1024 * 1024))} MB
              preferred. Larger photos are compressed automatically to that size. Up to{" "}
              {GALLERY_MAX_PHOTOS_PER_ALBUM} photos per album.
            </Label>
            {uploadError ? (
              <p role="alert" className="text-destructive text-xs">
                {uploadError}
              </p>
            ) : null}
          </CardContent>
        </Card>
      </aside>
      {editing ? <AlbumDialog album={album} onClose={() => setEditing(false)} /> : null}

      <Dialog
        open={captionEdit !== null}
        onOpenChange={(open) => {
          if (!open && busy !== captionEdit?.photo.id) setCaptionEdit(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit caption</DialogTitle>
            <DialogDescription>
              Optional short text shown with this photo. Leave blank to clear it.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-photo-caption">Caption</Label>
            <Input
              id="edit-photo-caption"
              value={captionEdit?.value ?? ""}
              onChange={(e) =>
                setCaptionEdit((prev) => (prev ? { ...prev, value: e.target.value } : prev))
              }
              maxLength={300}
              placeholder="Lab demonstration"
              disabled={busy === captionEdit?.photo.id}
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void saveCaptionEdit();
                }
              }}
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setCaptionEdit(null)}
              disabled={busy === captionEdit?.photo.id}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void saveCaptionEdit()}
              disabled={busy === captionEdit?.photo.id}
            >
              {busy === captionEdit?.photo.id ? <Loader2 className="size-4 animate-spin" /> : null}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
