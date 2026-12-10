"use client";

import { useId, useRef, useState } from "react";
import { ImagePlus, Loader2, Trash2, Upload } from "lucide-react";

import { MEDIA_INTAKE_MAX_BYTES, type MediaKind, type MediaUploadResult } from "@eee/schemas";

import { FieldAlert } from "@/components/ui/field-alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { uploadFile } from "@/lib/uploads";
import { cn } from "@/lib/utils";

export type MultiMediaItem =
  | { kind: "existing"; id: string; previewUrl: string }
  | { kind: "new"; mediaId: string; previewUrl: string };

/**
 * Multi-image uploader capped at `max` images. Uploads each photo through `/api/uploads/image`
 * where the server compresses it to <= 2 MB WebP and returns an opaque `mediaId`.
 */
export function MultiImageUploadField({
  kind,
  items,
  onChange,
  max = 5,
  label = "Additional photos",
  description = "JPG, PNG or WebP. Large photos are optimised automatically (2 MB max each).",
  error: externalError,
  disabled,
  className,
}: {
  kind: MediaKind;
  items: MultiMediaItem[];
  onChange: (next: MultiMediaItem[]) => void;
  max?: number;
  label?: string;
  description?: string;
  error?: string | null;
  disabled?: boolean;
  className?: string;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const displayError = uploadError ?? externalError ?? null;
  const remaining = Math.max(0, max - items.length);
  const uploading = uploadingCount > 0;

  async function handleFiles(fileList: FileList | null | undefined) {
    if (!fileList || fileList.length === 0 || disabled || uploading) return;
    setUploadError(null);
    if (remaining <= 0) {
      setUploadError(`You can attach up to ${max} additional photos.`);
      return;
    }

    const picked = Array.from(fileList);
    const trimmed = picked.slice(0, remaining);
    if (picked.length > remaining) {
      setUploadError(
        `Only ${remaining} more ${remaining === 1 ? "photo" : "photos"} can be added (cap ${max}).`,
      );
    }

    const valid: File[] = [];
    for (const file of trimmed) {
      if (file.size > MEDIA_INTAKE_MAX_BYTES) {
        setUploadError(`"${file.name}" is larger than 15 MB. Choose a smaller image.`);
        continue;
      }
      valid.push(file);
    }
    if (valid.length === 0) {
      if (inputRef.current) inputRef.current.value = "";
      return;
    }

    setUploadingCount(valid.length);
    const added: MultiMediaItem[] = [];
    try {
      for (const file of valid) {
        const uploaded = await uploadFile<MediaUploadResult>(
          `/api/uploads/image?kind=${encodeURIComponent(kind)}`,
          file,
          "We couldn't upload one of the images. Check your connection and try again.",
        );
        if (!uploaded.ok) {
          setUploadError(uploaded.error);
          break;
        }
        added.push({
          kind: "new",
          mediaId: uploaded.data.mediaId,
          previewUrl: uploaded.data.previewUrl,
        });
      }
      if (added.length > 0) {
        onChange([...items, ...added].slice(0, max));
      }
    } finally {
      setUploadingCount(0);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function removeAt(idx: number) {
    setUploadError(null);
    onChange(items.filter((_, i) => i !== idx));
  }

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={inputId}>{label}</Label>
        <span className="num text-muted-foreground text-xs">
          {items.length} / {max}
        </span>
      </div>
      <input
        id={inputId}
        ref={inputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp"
        disabled={disabled || uploading || remaining === 0}
        className="sr-only"
        onChange={(e) => void handleFiles(e.target.files)}
      />

      {items.length > 0 ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {items.map((item, idx) => {
            const key = item.kind === "existing" ? `ex:${item.id}` : `new:${item.mediaId}`;
            return (
              <li
                key={key}
                className="bg-card group relative aspect-[4/3] overflow-hidden rounded-lg border"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.previewUrl}
                  alt={`Event photo ${idx + 1}`}
                  className="size-full object-cover"
                />
                <span className="num backdrop-blur-xs absolute left-1.5 top-1.5 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-medium text-white">
                  {idx + 1}
                </span>
                <Button
                  type="button"
                  size="icon"
                  variant="secondary"
                  disabled={disabled || uploading}
                  onClick={() => removeAt(idx)}
                  aria-label={`Remove photo ${idx + 1}`}
                  className="hover:bg-destructive absolute right-1.5 top-1.5 size-7 bg-black/65 text-white hover:text-white"
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </li>
            );
          })}
          {remaining > 0 ? (
            <li>
              <button
                type="button"
                disabled={disabled || uploading}
                onClick={() => inputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!disabled && !uploading) setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  void handleFiles(e.dataTransfer.files);
                }}
                className={cn(
                  "bg-card hover:bg-accent/40 flex aspect-[4/3] w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed p-3 text-center transition-colors disabled:opacity-50",
                  dragging && "border-primary bg-primary/5",
                )}
              >
                {uploading ? (
                  <>
                    <Loader2 className="text-primary size-5 animate-spin" />
                    <span className="text-muted-foreground text-[11px]">Uploading…</span>
                  </>
                ) : (
                  <>
                    <ImagePlus className="text-muted-foreground size-5" />
                    <span className="text-xs font-medium">Add photo</span>
                  </>
                )}
              </button>
            </li>
          ) : null}
        </ul>
      ) : (
        <button
          type="button"
          disabled={disabled || uploading}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled && !uploading) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void handleFiles(e.dataTransfer.files);
          }}
          className={cn(
            "bg-card hover:bg-accent/40 flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-6 text-center transition-colors disabled:opacity-50",
            dragging && "border-primary bg-primary/5",
            displayError && "border-destructive",
          )}
        >
          {uploading ? (
            <>
              <Loader2 className="text-primary size-5 animate-spin" />
              <span className="text-sm font-medium">
                Optimising {uploadingCount} {uploadingCount === 1 ? "image" : "images"}…
              </span>
            </>
          ) : (
            <>
              <span className="bg-surface-2 text-muted-foreground flex size-10 items-center justify-center rounded-full">
                <Upload className="size-4" />
              </span>
              <span className="text-sm font-medium">Upload up to {max} additional photos</span>
              <span className="text-muted-foreground text-xs">
                Drag and drop or click to choose multiple images
              </span>
            </>
          )}
        </button>
      )}

      {description ? <p className="text-muted-foreground text-xs">{description}</p> : null}
      {displayError ? <FieldAlert>{displayError}</FieldAlert> : null}
    </div>
  );
}
