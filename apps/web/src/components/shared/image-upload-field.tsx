"use client";

import { useId, useRef, useState } from "react";
import { ImagePlus, Replace, Trash2, Upload } from "lucide-react";

import { MEDIA_INTAKE_MAX_BYTES, type MediaKind, type MediaUploadResult } from "@eee/schemas";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { uploadFile } from "@/lib/uploads";
import { cn } from "@/lib/utils";

export type CoverMediaValue = {
  /** Undefined keeps the existing stored cover; null removes it; string commits a new upload. */
  mediaId: string | null | undefined;
  previewUrl: string | null;
};

/**
 * Shared cover-image uploader. Uploads the original photo to `/api/uploads/image`
 * where the server compresses it to <= 2 MB WebP and returns an opaque `mediaId`.
 */
export function ImageUploadField({
  kind,
  value,
  onChange,
  error: externalError,
  label = "Cover image",
  description = "JPG, PNG or WebP. Large photos are optimised automatically (stored at 2 MB max).",
  emptyTitle = "Upload a cover image",
  alt = "Cover preview",
  aspectClassName = "aspect-[16/9]",
  imageClassName,
  disabled,
  className,
}: {
  kind: Exclude<MediaKind, "gallery-photo">;
  value: CoverMediaValue;
  onChange: (next: CoverMediaValue) => void;
  error?: string | null;
  label?: string;
  description?: string;
  emptyTitle?: string;
  alt?: string;
  /** Tailwind aspect utility for the preview frame (e.g. `aspect-[4/5]` for portraits). */
  aspectClassName?: string;
  /** Optional classes applied to the preview `<img>` (e.g. `object-top` for portraits). */
  imageClassName?: string;
  disabled?: boolean;
  className?: string;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const displayError = uploadError ?? externalError ?? null;

  async function handleFile(file: File | undefined) {
    if (!file || disabled || uploading) return;
    setUploadError(null);
    if (file.size > MEDIA_INTAKE_MAX_BYTES) {
      setUploadError("That photo is larger than 15 MB. Choose a smaller image.");
      return;
    }

    setUploading(true);
    try {
      const uploaded = await uploadFile<MediaUploadResult>(
        `/api/uploads/image?kind=${encodeURIComponent(kind)}`,
        file,
        "We couldn't upload that image. Check your connection and try again.",
      );
      if (!uploaded.ok) {
        setUploadError(uploaded.error);
        return;
      }
      onChange({ mediaId: uploaded.data.mediaId, previewUrl: uploaded.data.previewUrl });
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Label htmlFor={inputId}>{label}</Label>
      <input
        id={inputId}
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={disabled || uploading}
        className="sr-only"
        onChange={(e) => void handleFile(e.target.files?.[0])}
      />

      {uploading ? (
        <div
          role="status"
          aria-live="polite"
          aria-busy="true"
          className="bg-card relative overflow-hidden rounded-lg border p-3"
        >
          <Skeleton className={cn(aspectClassName, "w-full max-w-md rounded-md")} />
          <p className="text-muted-foreground mt-2 text-xs">Optimising image…</p>
        </div>
      ) : value.previewUrl ? (
        <div
          className={cn(
            "bg-card flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-end",
            displayError && "border-destructive",
          )}
        >
          <div
            className={cn(
              "bg-muted relative w-full max-w-sm overflow-hidden rounded-md border",
              aspectClassName,
            )}
          >
            {/* Uploaded preview served by signed Storage URL or local demo route; avoids redundant next/image hop. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={value.previewUrl}
              alt={alt}
              className={cn(
                "size-full object-cover",
                kind === "person-photo" && "object-top",
                imageClassName,
              )}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled || uploading}
              onClick={() => inputRef.current?.click()}
            >
              <Replace className="size-4" /> Replace
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled || uploading}
              aria-label="Remove image"
              onClick={() => {
                setUploadError(null);
                onChange({ mediaId: null, previewUrl: null });
              }}
            >
              <Trash2 className="size-4" /> Remove
            </Button>
          </div>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled && !uploading) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void handleFile(e.dataTransfer.files?.[0]);
          }}
          className={cn(
            "bg-card flex flex-col items-start gap-3 rounded-lg border border-dashed p-4 transition-colors sm:flex-row sm:items-center sm:justify-between",
            dragging && "border-primary bg-primary/5",
            displayError && "border-destructive",
          )}
        >
          <div className="flex items-center gap-3">
            <span className="bg-muted text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-lg">
              <ImagePlus className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium">{emptyTitle}</p>
              <p className="text-muted-foreground text-xs">{description}</p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled || uploading}
            onClick={() => inputRef.current?.click()}
            className="shrink-0"
          >
            <Upload className="size-4" /> Choose image
          </Button>
        </div>
      )}

      {value.previewUrl ? <p className="text-muted-foreground text-xs">{description}</p> : null}

      {displayError ? (
        <p role="alert" className="text-destructive text-sm">
          {displayError}
        </p>
      ) : null}
    </div>
  );
}
