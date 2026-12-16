"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, ExternalLink, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";

import type { DoiLookupMetadata } from "@/features/papers/doi-parser";
import type { ActionResult } from "@/lib/errors/action-result";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type DoiExistingPaper = {
  id: string;
  title: string;
  year: number;
  status: string;
};

type LookupPayload = {
  metadata: DoiLookupMetadata | null;
  existingPaper: DoiExistingPaper | null;
};

export function DoiLookupBar({
  excludePaperId = null,
  initialValue = "",
  disabled = false,
  compact = false,
  onApply,
  onDuplicate,
}: {
  excludePaperId?: string | null;
  initialValue?: string;
  disabled?: boolean;
  compact?: boolean;
  onApply: (meta: DoiLookupMetadata) => void;
  onDuplicate?: (existing: DoiExistingPaper | null) => void;
}) {
  const [doiInput, setDoiInput] = useState(initialValue);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [existing, setExisting] = useState<DoiExistingPaper | null>(null);

  async function handleFetch() {
    const trimmed = doiInput.trim();
    if (!trimmed || loading || disabled) return;
    setLoading(true);
    setError(null);
    setExisting(null);
    onDuplicate?.(null);

    try {
      const sp = new URLSearchParams({ doi: trimmed });
      if (excludePaperId) sp.set("excludeId", excludePaperId);
      const res = await fetch(`/api/portal/doi-lookup?${sp}`, { credentials: "same-origin" });
      const json = (await res.json()) as ActionResult<LookupPayload>;
      if (!json.ok) {
        setError(json.error.description || json.error.title);
        return;
      }

      if (json.data.existingPaper) {
        setExisting(json.data.existingPaper);
        onDuplicate?.(json.data.existingPaper);
      }

      if (json.data.metadata) {
        onApply(json.data.metadata);
        const sources = [
          json.data.metadata.isiQuartileSource,
          json.data.metadata.quartileSource,
        ].filter(Boolean);
        const quartileNote = sources.length > 0 ? ` Auto-detected ${sources.join(" and ")}.` : "";
        toast.success("Imported details from DOI", {
          description: json.data.existingPaper
            ? "Note: a paper with this DOI already exists in MRSL."
            : `Review the filled fields and tag any MRSL co-authors below.${quartileNote}`,
        });
      } else if (!json.data.existingPaper) {
        setError("No metadata found for this DOI. You can still fill the fields manually.");
      }
    } catch {
      setError("Could not reach the DOI lookup service. Please try again or fill manually.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className={cn(
        "border-primary/20 bg-primary/[0.03] flex flex-col gap-2.5 rounded-xl border",
        compact ? "p-3.5" : "p-4 sm:p-5",
      )}
    >
      <div className="flex flex-col gap-0.5">
        <div className="flex items-center gap-1.5 text-sm font-semibold">
          <Sparkles className="text-primary size-4 shrink-0" aria-hidden="true" />
          Auto-fill from DOI
        </div>
        <p className="text-muted-foreground text-xs">
          Paste a DOI or DOI link to fetch title, year, venue, abstract, and authors automatically —
          or skip this and enter details manually below.
        </p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          value={doiInput}
          onChange={(e) => {
            setDoiInput(e.target.value);
            if (error) setError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void handleFetch();
            }
          }}
          placeholder="https://doi.org/10.1016/... or 10.1109/..."
          className="num bg-background flex-1"
          disabled={disabled || loading}
          aria-label="DOI or DOI link"
        />
        <Button
          type="button"
          variant="secondary"
          className="press shrink-0"
          disabled={disabled || loading || !doiInput.trim()}
          onClick={() => void handleFetch()}
        >
          {loading ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
          {loading ? "Fetching…" : "Fetch details"}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-destructive text-xs">
          {error}
        </p>
      ) : null}
      {existing ? (
        <div
          role="alert"
          className="flex flex-wrap items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-950 dark:text-amber-200"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <div className="min-w-0 flex-1">
            <p className="font-medium">This paper already exists in MRSL</p>
            <p className="mt-0.5 opacity-90">
              “{existing.title}” ({existing.year}) is already recorded ({existing.status}). Instead
              of adding a duplicate, ask the submitter or an admin to tag you as a co-author.
            </p>
          </div>
          {existing.status === "published" ? (
            <Button variant="outline" size="sm" asChild className="h-7 shrink-0 text-xs">
              <Link href={`/papers/${existing.id}`} target="_blank" rel="noreferrer">
                <ExternalLink className="size-3.5" /> View paper
              </Link>
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
