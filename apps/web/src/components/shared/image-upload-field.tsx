"use client";

import { useId, useRef, useState } from "react";
import { ImagePlus, Replace, Trash2, Upload } from "lucide-react";

import { MEDIA_INTAKE_MAX_BYTES, type MediaKind, type MediaUploadResult } from "@eee/schemas";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type UploadEnvelope =
  | { ok: true; data: MediaUploadResult }
  | { ok: false; error: { title: string; description: string } };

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
  label = "Cover image",
  description = "JPG, PNG or WebP. Large photos are optimised automatically (stored at 2 MB max).",
  alt = "Cover preview",
  disabled,
  className,
}: {
  kind: Exclude<MediaKind, "gallery-photo">;
  value: CoverMediaValue;
  onChange: (next: CoverMediaValue) => void;
  label?: string;
  description?: string;
  alt?: string;
  disabled?: boolean;
  className?: string;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFile(file: File | undefined) {
    if (!file || disabled || uploading) return;
    setError(null);
    if (file.size > MEDIA_INTAKE_MAX_BYTES) {
      setError("That photo is larger than 15 MB. Choose a smaller image.");
      return;
    }

    setUploading(true);
    try {
      const body = new FormData();
      body.set("file", file);
      const res = await fetch(`/api/uploads/image?kind=${encodeURIComponent(kind)}`, {
        method: "POST",
        body,
      });
      const json = (await res.json()) as UploadEnvelope;
      if (!json.ok) {
        setError(json.error.description);
        return;
      }
      onChange({ mediaId: json.data.mediaId, previewUrl: json.data.previewUrl });
    } catch {
      setError("We couldn't upload that image. Check your connection and try again.");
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
          className="bg-card relative overflow-hidden rounded-lg border p-3"
        >
          <Skeleton className="aspect-[16/9] w-full max-w-md rounded-md" />
          <p className="text-muted-foreground mt-2 text-xs">Optimising image…</p>
        </div>
      ) : value.previewUrl ? (
        <div className="bg-card flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-end">
          <div className="bg-muted relative aspect-[16/9] w-full max-w-sm overflow-hidden rounded-md border">
            {/* Uploaded preview served by signed Storage URL or local demo route; avoids redundant next/image hop. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={value.previewUrl} alt={alt} className="size-full object-cover" />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => inputRef.current?.click()}
            >
              <Replace className="size-4" /> Replace
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              aria-label="Remove cover image"
              onClick={() => {
                setError(null);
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
            if (!disabled) setDragging(true);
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
          )}
        >
          <div className="flex items-center gap-3">
            <span className="bg-muted text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-lg">
              <ImagePlus className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium">Upload a cover image</p>
              <p className="text-muted-foreground text-xs">{description}</p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
            className="shrink-0"
          >
            <Upload className="size-4" /> Choose image
          </Button>
        </div>
      )}

      {value.previewUrl ? <p className="text-muted-foreground text-xs">{description}</p> : null}

      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
    </div>
  );
}
