"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Download, FileText, Loader2, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";

import { PERSON_CV_MAX_BYTES, type CvUploadResult, type PersonPublic } from "@eee/schemas";

import { Button } from "@/components/ui/button";
import { updateMyProfileCvAction } from "@/features/people/actions";
import { keys } from "@/lib/query/keys";

const MAX_CV_MB = Math.round(PERSON_CV_MAX_BYTES / (1024 * 1024));

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * My Profile CV control. Upload/replace/remove commits immediately — no form Save needed.
 */
export function ProfileCvEditor({ person }: { person: PersonPublic }) {
  const router = useRouter();
  const qc = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(person.cvPath ?? null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [sizeLabel, setSizeLabel] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<"upload" | "remove" | null>(null);
  const busy = busyAction !== null;
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPreviewUrl(person.cvPath ?? null);
  }, [person.cvPath]);

  async function commitCv(
    cvMediaId: string | null,
    next: { previewUrl: string | null; fileName?: string | null },
  ) {
    const previous = { previewUrl, fileName };
    setPreviewUrl(next.previewUrl);
    setFileName(next.fileName ?? null);
    try {
      const res = await updateMyProfileCvAction({ cvMediaId });
      if (!res.ok) {
        setPreviewUrl(previous.previewUrl);
        setFileName(previous.fileName);
        const fieldHint = res.error.fieldErrors
          ? Object.values(res.error.fieldErrors)[0]
          : undefined;
        toast.error(res.error.title, {
          description: fieldHint ?? res.error.description,
        });
        return false;
      }
      toast.success(cvMediaId === null ? "CV removed" : "CV updated");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["admin", "table", "people"] }),
        qc.invalidateQueries({ queryKey: keys.people.all }),
        qc.invalidateQueries({ queryKey: ["search"] }),
      ]);
      router.refresh();
      return true;
    } catch {
      setPreviewUrl(previous.previewUrl);
      setFileName(previous.fileName);
      toast.error("Could not update CV", { description: "Please try again." });
      return false;
    }
  }

  async function handleFile(file: File | undefined) {
    if (!file || busy) return;
    setError(null);

    const looksPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    if (!looksPdf) {
      const msg = "Please select a PDF file (.pdf).";
      setError(msg);
      toast.error("Invalid file type", { description: msg });
      return;
    }
    if (file.size === 0) {
      const msg = "The selected PDF file is empty.";
      setError(msg);
      toast.error("Empty file", { description: msg });
      return;
    }
    if (file.size > PERSON_CV_MAX_BYTES) {
      const msg = `CV must be under ${MAX_CV_MB} MB.`;
      setError(msg);
      toast.error("File too large", { description: msg });
      return;
    }

    setBusyAction("upload");
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/uploads/cv", { method: "POST", body });
      if (res.status === 413) {
        const msg = `CV must be under ${MAX_CV_MB} MB.`;
        setError(msg);
        toast.error("File too large", { description: msg });
        return;
      }
      type CvUploadResponse =
        | { ok: true; data: CvUploadResult }
        | {
            ok: false;
            error?: { title?: string; description?: string; fieldErrors?: Record<string, string> };
          };
      let json: CvUploadResponse | null = null;
      try {
        json = (await res.json()) as CvUploadResponse;
      } catch {
        json = null;
      }
      if (!res.ok || !json || !json.ok) {
        const msg =
          (json &&
            !json.ok &&
            (json.error?.fieldErrors?.file || json.error?.description || json.error?.title)) ||
          "Could not upload CV. Please try again.";
        setError(msg);
        toast.error("Upload failed", { description: msg });
        return;
      }
      setSizeLabel(formatBytes(json.data.bytes));
      await commitCv(json.data.cvId, {
        previewUrl: json.data.previewUrl,
        fileName: json.data.fileName,
      });
    } catch {
      const msg = "Network error while uploading CV. Please try again.";
      setError(msg);
      toast.error("Upload failed", { description: msg });
    } finally {
      setBusyAction(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="flex flex-col gap-2.5">
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        disabled={busy}
        onChange={(e) => void handleFile(e.target.files?.[0])}
      />

      {previewUrl ? (
        <div className="bg-surface/60 flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              <FileText className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{fileName || "Curriculum Vitae (PDF)"}</p>
              <p className="text-muted-foreground text-xs">
                Saved on your public profile{sizeLabel ? ` · ${sizeLabel}` : ""}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" asChild>
              <a href={previewUrl} target="_blank" rel="noopener noreferrer">
                <Download className="size-3.5" /> Preview
              </a>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
            >
              {busyAction === "upload" ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Upload className="size-3.5" />
              )}{" "}
              Replace PDF
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-muted-foreground hover:text-destructive"
              disabled={busy}
              onClick={() => {
                if (busy) return;
                void (async () => {
                  setBusyAction("remove");
                  setError(null);
                  try {
                    const ok = await commitCv(null, { previewUrl: null, fileName: null });
                    if (ok) setSizeLabel(null);
                  } finally {
                    setBusyAction(null);
                  }
                })();
              }}
            >
              {busyAction === "remove" ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Trash2 className="size-3.5" />
              )}{" "}
              Remove
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="bg-muted text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-lg">
              <FileText className="size-5" aria-hidden="true" />
            </span>
            <div className="flex flex-col gap-0.5">
              <p className="text-sm font-medium">No CV uploaded</p>
              <p className="text-muted-foreground text-xs">
                PDF up to {MAX_CV_MB} MB. Saves immediately — no need to click Save changes.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
          >
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />}{" "}
            Upload CV (PDF)
          </Button>
        </div>
      )}

      {error ? (
        <p role="alert" className="text-destructive text-xs font-medium">
          {error}
        </p>
      ) : null}
    </div>
  );
}
