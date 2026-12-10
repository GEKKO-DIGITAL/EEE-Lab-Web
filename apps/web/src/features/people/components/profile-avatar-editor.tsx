"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { MEDIA_INTAKE_MAX_BYTES, type MediaUploadResult, type PersonPublic } from "@eee/schemas";

import { PersonPhoto } from "@/components/shared/person-photo";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { updateMyProfilePhotoAction } from "@/features/people/actions";
import { keys } from "@/lib/query/keys";
import { uploadFile } from "@/lib/uploads";
import { cn } from "@/lib/utils";

/**
 * My Profile avatar with a pencil control. Choosing a file uploads + commits immediately
 * (replacing and deleting the previous Supabase object). Remove clears the photo.
 */
export function ProfileAvatarEditor({ person }: { person: PersonPublic }) {
  const qc = useQueryClient();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(person.photoPath ?? null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setPreviewUrl(person.photoPath ?? null);
  }, [person.photoPath]);

  async function commitPhoto(photoMediaId: string | null, localPreview: string | null) {
    const previousPreview = previewUrl;
    setPreviewUrl(localPreview);
    const res = await updateMyProfilePhotoAction({ photoMediaId });
    if (!res.ok) {
      setPreviewUrl(previousPreview);
      const fieldHint = res.error.fieldErrors ? Object.values(res.error.fieldErrors)[0] : undefined;
      toast.error(res.error.title, {
        description: fieldHint ?? res.error.description,
      });
      return false;
    }
    toast.success(photoMediaId === null ? "Photo removed" : "Photo updated");
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["admin", "table", "people"] }),
      qc.invalidateQueries({ queryKey: keys.people.all }),
      qc.invalidateQueries({ queryKey: ["search"] }),
    ]);
    return true;
  }

  async function handleFile(file: File | undefined) {
    if (!file || busy) return;
    if (file.size > MEDIA_INTAKE_MAX_BYTES) {
      toast.error("That photo is larger than 15 MB. Choose a smaller image.");
      return;
    }
    setBusy(true);
    try {
      const uploaded = await uploadFile<MediaUploadResult>(
        "/api/uploads/image?kind=person-photo",
        file,
        "We couldn't upload that image. Check your connection and try again.",
      );
      if (!uploaded.ok) {
        toast.error(uploaded.error);
        return;
      }
      await commitPhoto(uploaded.data.mediaId, uploaded.data.previewUrl);
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="flex items-center gap-3">
      <div className="relative shrink-0">
        <PersonPhoto
          person={{
            photoPath: previewUrl,
            fullName: person.fullName,
            type: person.type,
          }}
          size="lg"
          sizes="56px"
          className={cn(busy && "opacity-70")}
        />
        {busy ? (
          <span className="bg-background/80 absolute inset-0 flex items-center justify-center rounded-full">
            <Loader2 className="text-muted-foreground size-4 animate-spin" aria-hidden />
          </span>
        ) : null}
        <input
          id={inputId}
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          disabled={busy}
          onChange={(e) => void handleFile(e.target.files?.[0])}
        />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              size="icon-sm"
              variant="secondary"
              disabled={busy}
              aria-label="Edit profile photo"
              className="border-background absolute -bottom-0.5 -right-0.5 size-7 rounded-full border shadow-sm"
            >
              <Pencil className="size-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-48">
            <DropdownMenuItem
              disabled={busy}
              onSelect={() => {
                void Promise.resolve().then(() => inputRef.current?.click());
              }}
            >
              <Pencil className="size-4" />
              {previewUrl ? "Replace photo" : "Upload photo"}
            </DropdownMenuItem>
            {previewUrl ? (
              <DropdownMenuItem
                disabled={busy}
                className="text-destructive focus:text-destructive"
                onSelect={() => {
                  void (async () => {
                    setBusy(true);
                    try {
                      await commitPhoto(null, null);
                    } finally {
                      setBusy(false);
                    }
                  })();
                }}
              >
                <Trash2 className="size-4" />
                Remove photo
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{person.fullName}</p>
        <p className="text-muted-foreground text-xs">
          JPG, PNG or WebP under 1 MB preferred. Saves immediately — no need to click Save changes.
          Larger photos are compressed automatically.
        </p>
      </div>
    </div>
  );
}
