"use client";

import { Plus, Trash2 } from "lucide-react";

import {
  PROFILE_PUBLICATION_TYPE_LABEL,
  profilePublicationType,
  type ProfilePublication,
  type ProfilePublicationType,
} from "@eee/schemas";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { StringListField } from "@/features/people/components/string-list-field";

export type PublicationDraft = {
  id: string;
  title: string;
  year: string;
  type: ProfilePublicationType;
  venue: string;
  doi: string;
  authors: string[];
  abstract: string;
  tags: string;
  url: string;
  mrslAffiliated: boolean;
};

const MAX_PUBLICATIONS = 500;
let draftCounter = 0;

function nextDraftId(): string {
  draftCounter += 1;
  return `pub-new-${draftCounter}`;
}

export function toPublicationDrafts(items: ProfilePublication[] | undefined): PublicationDraft[] {
  if (!Array.isArray(items)) return [];
  return items.map((p, i) => ({
    id: `pub-init-${i}`,
    title: p.title,
    year: String(p.year),
    type: p.type,
    venue: p.venue ?? "",
    doi: p.doi ?? "",
    authors: Array.isArray(p.authors)
      ? p.authors
      : typeof p.authors === "string" && (p.authors as string).trim()
        ? (p.authors as string)
            .split(",")
            .map((a) => a.trim())
            .filter(Boolean)
        : [],
    abstract: p.abstract ?? "",
    tags: Array.isArray(p.tags) ? p.tags.join(", ") : "",
    url: p.url ?? "",
    mrslAffiliated: Boolean(p.mrslAffiliated),
  }));
}

export function serializePublicationDrafts(
  drafts: PublicationDraft[],
): { ok: true; items: ProfilePublication[] } | { ok: false; error: string } {
  const items: ProfilePublication[] = [];
  for (let i = 0; i < drafts.length; i++) {
    const d = drafts[i]!;
    const title = d.title.trim();
    const venue = d.venue.trim();
    const doi = d.doi.trim();
    const authors = (Array.isArray(d.authors) ? d.authors : [])
      .map((a) => a.trim())
      .filter(Boolean)
      .slice(0, 30);
    const abstract = d.abstract.trim();
    const url = d.url.trim();
    const tags = d.tags
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 12);
    const yearStr = d.year.trim();
    // Ignore completely blank rows.
    if (
      !title &&
      !venue &&
      !doi &&
      authors.length === 0 &&
      !abstract &&
      !url &&
      tags.length === 0
    ) {
      continue;
    }
    if (!title) {
      return { ok: false, error: `Publication #${i + 1} needs a title.` };
    }
    const year = Number(yearStr);
    if (!Number.isInteger(year) || year < 1950 || year > 2100) {
      return { ok: false, error: `Publication #${i + 1} needs a valid 4-digit year (1950–2100).` };
    }
    if (url && !/^https?:\/\//i.test(url)) {
      return { ok: false, error: `Publication #${i + 1} publisher link must start with https://.` };
    }
    if (tags.some((t) => t.length > 40)) {
      return {
        ok: false,
        error: `Publication #${i + 1} has a keyword/tag longer than 40 characters.`,
      };
    }
    items.push({
      title,
      year,
      type: d.type,
      venue,
      doi,
      authors,
      abstract,
      tags,
      url,
      mrslAffiliated: Boolean(d.mrslAffiliated),
    });
  }
  return { ok: true, items };
}

export function ProfilePublicationsEditor({
  items,
  onChange,
  disabled,
  error,
}: {
  items: PublicationDraft[];
  onChange: (next: PublicationDraft[]) => void;
  disabled?: boolean;
  error?: string | null;
}) {
  function updateAt(index: number, patch: Partial<PublicationDraft>) {
    onChange(items.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function removeAt(index: number) {
    onChange(items.filter((_, i) => i !== index));
  }

  function addItem() {
    if (items.length >= MAX_PUBLICATIONS) return;
    onChange([
      ...items,
      {
        id: nextDraftId(),
        title: "",
        year: String(new Date().getFullYear()),
        type: "journal",
        venue: "",
        doi: "",
        authors: [],
        abstract: "",
        tags: "",
        url: "",
        mrslAffiliated: false,
      },
    ]);
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {items.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border border-dashed px-4 py-3 text-xs">
          No manually added publications yet. Click &ldquo;Add publication&rdquo; to list journal
          articles, conference papers, book chapters, theses, or patents. Lab publications linked to
          this profile also appear automatically.
        </p>
      ) : (
        <ul className="flex flex-col gap-4">
          {items.map((pub, i) => (
            <li
              key={pub.id}
              className="bg-surface/60 flex flex-col gap-4 rounded-xl border p-4 sm:p-5"
            >
              <div className="flex items-center justify-between gap-2 border-b pb-2.5">
                <span className="num text-muted-foreground text-xs font-semibold uppercase tracking-wider">
                  Publication #{i + 1}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="text-muted-foreground hover:text-destructive h-7 px-2 text-xs"
                  disabled={disabled}
                  onClick={() => removeAt(i)}
                >
                  <Trash2 className="size-3.5" /> Remove
                </Button>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`pub-title-${pub.id}`}>Title</Label>
                <Input
                  id={`pub-title-${pub.id}`}
                  value={pub.title}
                  maxLength={400}
                  disabled={disabled}
                  placeholder="Full title of the paper or publication"
                  onChange={(e) => updateAt(i, { title: e.target.value })}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-[150px_110px_1fr]">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`pub-type-${pub.id}`}>Type</Label>
                  <Select
                    value={pub.type}
                    disabled={disabled}
                    onValueChange={(v) => updateAt(i, { type: v as ProfilePublicationType })}
                  >
                    <SelectTrigger id={`pub-type-${pub.id}`} className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {profilePublicationType.options.map((t) => (
                        <SelectItem key={t} value={t}>
                          {PROFILE_PUBLICATION_TYPE_LABEL[t]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`pub-year-${pub.id}`}>Year</Label>
                  <Input
                    id={`pub-year-${pub.id}`}
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    className="num"
                    value={pub.year}
                    disabled={disabled}
                    placeholder="2026"
                    onChange={(e) =>
                      updateAt(i, { year: e.target.value.replace(/\D+/g, "").slice(0, 4) })
                    }
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`pub-venue-${pub.id}`}>Venue (Journal / Conference)</Label>
                  <Input
                    id={`pub-venue-${pub.id}`}
                    value={pub.venue}
                    maxLength={240}
                    disabled={disabled}
                    placeholder="e.g. IEEE Transactions on …, Materials Today Communications"
                    onChange={(e) => updateAt(i, { venue: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`pub-doi-${pub.id}`}>DOI (optional)</Label>
                  <Input
                    id={`pub-doi-${pub.id}`}
                    className="num"
                    value={pub.doi}
                    maxLength={120}
                    disabled={disabled}
                    placeholder="10.1109/..."
                    onChange={(e) => updateAt(i, { doi: e.target.value })}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`pub-url-${pub.id}`}>Publisher link (optional)</Label>
                  <Input
                    id={`pub-url-${pub.id}`}
                    type="url"
                    inputMode="url"
                    value={pub.url}
                    maxLength={500}
                    disabled={disabled}
                    placeholder="https://..."
                    onChange={(e) => updateAt(i, { url: e.target.value })}
                  />
                </div>
              </div>

              <StringListField
                label="Authors (optional)"
                description="Add each author in order. Press Enter or click Add author for more."
                values={pub.authors}
                onChange={(next) => updateAt(i, { authors: next })}
                placeholder="e.g. M. A. Azadi"
                addLabel="Add author"
                max={30}
                maxLength={120}
                disabled={disabled}
              />

              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`pub-tags-${pub.id}`}>Keywords / tags (optional)</Label>
                <Input
                  id={`pub-tags-${pub.id}`}
                  value={pub.tags}
                  maxLength={600}
                  disabled={disabled}
                  placeholder="DFT, Perovskites, Solar cells (comma-separated)"
                  onChange={(e) => updateAt(i, { tags: e.target.value })}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`pub-abstract-${pub.id}`}>Abstract (optional)</Label>
                <Textarea
                  id={`pub-abstract-${pub.id}`}
                  rows={3}
                  maxLength={5000}
                  value={pub.abstract}
                  disabled={disabled}
                  placeholder="Short summary of the paper's key findings"
                  onChange={(e) => updateAt(i, { abstract: e.target.value })}
                />
              </div>

              <label className="has-[[data-state=checked]]:border-primary/50 has-[[data-state=checked]]:bg-primary/5 flex cursor-pointer items-start gap-2.5 rounded-lg border px-3.5 py-2.5">
                <Checkbox
                  id={`pub-mrsl-${pub.id}`}
                  className="mt-0.5"
                  checked={pub.mrslAffiliated}
                  disabled={disabled}
                  onCheckedChange={(v) => updateAt(i, { mrslAffiliated: v === true })}
                />
                <span className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium leading-none">MRSL affiliated</span>
                  <span className="text-muted-foreground text-xs">
                    Check this to feature this publication in the public MRSL Publications section
                    (/papers).
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
      {error ? (
        <p role="alert" className="text-destructive text-xs font-medium">
          {error}
        </p>
      ) : null}
      {items.length < MAX_PUBLICATIONS ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-fit"
          disabled={disabled}
          onClick={addItem}
        >
          <Plus className="size-4" /> Add publication
        </Button>
      ) : null}
    </div>
  );
}
