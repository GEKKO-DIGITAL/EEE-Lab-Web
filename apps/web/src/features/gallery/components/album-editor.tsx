"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ImagePlus, Loader2, Pencil, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";

import type { GalleryPhotoPublic } from "@eee/schemas";

import { AlbumDialog } from "@/features/gallery/components/gallery-admin";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  addPhotoAction,
  removePhotoAction,
  reorderPhotosAction,
  updatePhotoAction,
} from "@/features/gallery/actions";
import { cn } from "@/lib/utils";

type Album = {
  id: string;
  title: string;
  description: string | null;
  takenAt: string | null;
  status: string;
  coverUrl: string | null;
};

export function AlbumEditor({
  album,
  photos,
  uploadsEnabled,
}: {
  album: Album;
  photos: GalleryPhotoPublic[];
  uploadsEnabled: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [pending, start] = useTransition();
  const [url, setUrl] = useState("");
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  function add() {
    if (!url.trim()) return;
    start(async () => {
      const res = await addPhotoAction({ albumId: album.id, path: url.trim(), caption });
      if (res.ok) {
        toast.success("Photo added");
        setUrl("");
        setCaption("");
        router.refresh();
      } else
        toast.error(res.error.title, {
          description: res.error.fieldErrors?.path ?? res.error.description,
        });
    });
  }

  async function move(index: number, dir: -1 | 1) {
    const next = [...photos];
    const target = index + dir;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target]!, next[index]!];
    setBusy(next[target]!.id);
    const res = await reorderPhotosAction({ albumId: album.id, order: next.map((p) => p.id) });
    setBusy(null);
    if (res.ok) router.refresh();
    else toast.error(res.error.title, { description: res.error.description });
  }

  async function remove(id: string) {
    setBusy(id);
    const res = await removePhotoAction({ albumId: album.id, photoId: id });
    setBusy(null);
    if (res.ok) {
      toast.success("Photo removed");
      router.refresh();
    } else toast.error(res.error.title, { description: res.error.description });
  }

  async function setCover(id: string) {
    const res = await updatePhotoAction({ albumId: album.id, photoId: id, cover: true });
    if (res.ok) {
      toast.success("Cover updated");
      router.refresh();
    } else toast.error(res.error.title, { description: res.error.description });
  }

  async function editCaption(p: GalleryPhotoPublic) {
    const next = window.prompt("Caption", p.caption ?? "");
    if (next === null) return;
    const res = await updatePhotoAction({ albumId: album.id, photoId: p.id, caption: next });
    if (res.ok) router.refresh();
    else toast.error(res.error.title, { description: res.error.description });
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
                Add photos from the panel on the right. The first photo becomes the cover.
              </p>
            </CardContent>
          </Card>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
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
                {album.coverUrl && album.coverUrl === p.url ? (
                  <span className="bg-background/90 absolute left-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
                    Cover
                  </span>
                ) : null}
                <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-gradient-to-t from-black/70 to-transparent p-2 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
                  <div className="flex gap-0.5">
                    <Button
                      size="icon-xs"
                      variant="secondary"
                      onClick={() => void move(i, -1)}
                      disabled={i === 0}
                      aria-label="Move earlier"
                    >
                      <ArrowUp className="size-3" />
                    </Button>
                    <Button
                      size="icon-xs"
                      variant="secondary"
                      onClick={() => void move(i, 1)}
                      disabled={i === photos.length - 1}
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
                      aria-label="Use as cover"
                    >
                      <Star className="size-3" />
                    </Button>
                    <Button
                      size="icon-xs"
                      variant="secondary"
                      onClick={() => void editCaption(p)}
                      aria-label="Edit caption"
                    >
                      <Pencil className="size-3" />
                    </Button>
                    <Button
                      size="icon-xs"
                      variant="destructive"
                      onClick={() => void remove(p.id)}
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
            <h2 className="text-sm font-semibold">Add a photo</h2>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="photo-url">Image link</Label>
              <Input
                id="photo-url"
                type="url"
                placeholder="https://…/photo.jpg"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="photo-caption">Caption</Label>
              <Input
                id="photo-caption"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                maxLength={300}
              />
            </div>
            <Button onClick={add} disabled={pending || !url.trim()} className="press">
              {pending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <ImagePlus className="size-4" />
              )}{" "}
              Add photo
            </Button>
            <p className="text-muted-foreground text-xs">
              {uploadsEnabled
                ? "Direct uploads from your computer are available once Firebase Storage is connected."
                : "Demo mode: paste image links. File uploads switch on automatically with Firebase Storage."}
            </p>
          </CardContent>
        </Card>
      </aside>
      {editing ? <AlbumDialog album={album} onClose={() => setEditing(false)} /> : null}
    </div>
  );
}
