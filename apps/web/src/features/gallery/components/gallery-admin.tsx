"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image as ImageIcon, Loader2, Plus, Trash2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { GALLERY_MAX_ALBUMS, GALLERY_MAX_PHOTOS_PER_ALBUM } from "@eee/schemas";

import { AdminTable } from "@/components/admin/admin-table";
import { ConfirmAction } from "@/components/admin/confirm-action";
import type { ColumnDef } from "@/components/admin/data-table";
import { StatusPill } from "@/components/shared/status-pill";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { deleteAlbumAction, saveAlbumAction } from "@/features/gallery/actions";
import { applyFieldErrors } from "@/lib/forms";
import { formatDate } from "@/lib/format";
import { keys } from "@/lib/query/keys";
import type { AlbumAdminRow } from "@/app/api/admin/gallery/route";

const schema = z.object({
  title: z.string().trim().min(2, "Add a title").max(160),
  description: z.string().trim().max(600),
  takenAt: z.string(),
  published: z.boolean(),
});
type Values = z.infer<typeof schema>;

export function GalleryAdmin() {
  const params = useMemo(() => ({}), []);
  const [creating, setCreating] = useState(false);
  const albumCapQuery = useQuery({
    queryKey: ["admin", "gallery", "album-cap"],
    queryFn: async () => {
      const res = await fetch(`/api/admin/gallery?limit=${GALLERY_MAX_ALBUMS + 1}`);
      if (!res.ok) return { count: 0 };
      const json = (await res.json()) as { ok?: boolean; data?: { items?: AlbumAdminRow[] } };
      return { count: json.data?.items?.length ?? 0 };
    },
  });
  const atAlbumCap = (albumCapQuery.data?.count ?? 0) >= GALLERY_MAX_ALBUMS;
  const columns = useMemo<ColumnDef<AlbumAdminRow, unknown>[]>(
    () => [
      {
        id: "title",
        header: "Album",
        accessorFn: (r) => r.title,
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <span className="bg-muted flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md">
              {row.original.coverUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={row.original.coverUrl} alt="" className="size-full object-cover" />
              ) : (
                <ImageIcon className="text-muted-foreground size-4" />
              )}
            </span>
            <div className="min-w-0 max-w-[10rem] sm:max-w-xs md:max-w-md">
              <p className="truncate font-medium">{row.original.title}</p>
              <p className="num text-muted-foreground text-xs">
                {row.original.photoCount} photos
                {row.original.takenAt ? ` · ${formatDate(row.original.takenAt)}` : ""}
              </p>
            </div>
          </div>
        ),
      },
      {
        id: "status",
        header: "Status",
        accessorFn: (r) => r.status,
        cell: ({ row }) => <StatusPill status={row.original.status} />,
      },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        meta: { align: "right" as const },
        cell: ({ row }) => (
          <ConfirmAction
            action={() => deleteAlbumAction({ id: row.original.id })}
            title={`Delete “${row.original.title}”?`}
            description="All photos in the album are removed from the site and from storage."
            confirmLabel="Delete album"
            successMessage="Album deleted"
            invalidate={[
              ["admin", "table", "gallery"],
              ["admin", "gallery", "album-cap"],
            ]}
            variant="ghost"
            size="icon-sm"
          >
            <Trash2 className="text-muted-foreground size-4" />
          </ConfirmAction>
        ),
      },
    ],
    [],
  );
  return (
    <>
      <AdminTable<AlbumAdminRow>
        queryKey={keys.admin.table("gallery", params)}
        path="/api/admin/gallery"
        params={params}
        columns={columns}
        rowHref={(r) => `/portal/admin/gallery/${r.id}`}
        emptyMessage="No albums yet."
        toolbar={
          <div className="flex w-full flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-muted-foreground text-xs">
              Up to {GALLERY_MAX_ALBUMS} albums · {GALLERY_MAX_PHOTOS_PER_ALBUM} photos each
              {atAlbumCap ? " · Delete an album to create another" : ""}
            </p>
            <Button
              onClick={() => setCreating(true)}
              className="press"
              disabled={atAlbumCap || albumCapQuery.isLoading}
            >
              <Plus className="size-4" /> New album
            </Button>
          </div>
        }
      />
      {creating ? (
        <AlbumDialog
          album={null}
          onClose={() => {
            setCreating(false);
            void albumCapQuery.refetch();
          }}
        />
      ) : null}
    </>
  );
}

export function AlbumDialog({
  album,
  onClose,
}: {
  album: {
    id: string;
    title: string;
    description: string | null;
    takenAt: string | null;
    status: string;
  } | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const [pending, start] = useTransition();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: album?.title ?? "",
      description: album?.description ?? "",
      takenAt: album?.takenAt ? album.takenAt.slice(0, 10) : "",
      published: album ? album.status === "published" : true,
    },
  });
  function onSubmit(v: Values) {
    start(async () => {
      const res = await saveAlbumAction({
        id: album?.id ?? null,
        status: v.published ? "published" : "draft",
        data: {
          title: v.title,
          description: v.description,
          takenAt: v.takenAt ? new Date(`${v.takenAt}T12:00:00`).toISOString() : null,
        },
      });
      if (res.ok) {
        toast.success(album ? "Album updated" : "Album created");
        await Promise.all([
          qc.invalidateQueries({ queryKey: ["admin", "table", "gallery"] }),
          qc.invalidateQueries({ queryKey: ["admin", "gallery", "album-cap"] }),
        ]);
        onClose();
        if (album) router.refresh();
        else router.push(`/portal/admin/gallery/${res.data.id}`);
      } else {
        applyFieldErrors(form, res.error.fieldErrors);
        toast.error(res.error.title, { description: res.error.description });
      }
    });
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-5" noValidate>
            <DialogHeader>
              <DialogTitle>{album ? "Edit album" : "New album"}</DialogTitle>
              <DialogDescription>
                {album
                  ? "Update the album details."
                  : `Create the album first, then add up to ${GALLERY_MAX_PHOTOS_PER_ALBUM} photos. The gallery holds at most ${GALLERY_MAX_ALBUMS} albums.`}
              </DialogDescription>
            </DialogHeader>
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Title</FormLabel>
                  <FormControl>
                    <Input placeholder="Tech Fest 2026" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea rows={3} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="takenAt"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Date</FormLabel>
                  <FormControl>
                    <Input type="date" className="num" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="published"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center gap-2 space-y-0">
                  <FormControl>
                    <Checkbox
                      checked={field.value}
                      onCheckedChange={(v) => field.onChange(v === true)}
                    />
                  </FormControl>
                  <FormLabel className="font-normal">Visible on the public gallery</FormLabel>
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={onClose} disabled={pending}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending} className="press">
                {pending ? <Loader2 className="size-4 animate-spin" /> : null}{" "}
                {album ? "Save" : "Create album"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function BackToGallery() {
  return (
    <Link
      href="/portal/admin/gallery"
      className="text-muted-foreground hover:text-foreground text-sm"
    >
      ← Gallery
    </Link>
  );
}
