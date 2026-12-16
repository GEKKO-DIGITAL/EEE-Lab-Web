"use client";

import { useState } from "react";
import Link from "next/link";
import { ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";

import {
  ISI_QUARTILE_LABEL,
  isiQuartile,
  PAPER_QUARTILE_LABEL,
  PAPER_TYPE_LABEL,
  paperQuartile,
  PROFILE_PUBLICATION_TYPE_LABEL,
  profilePublicationType,
  type IsiQuartile,
  type PaperPublic,
  type PaperQuartile,
  type ProfilePublication,
  type ProfilePublicationType,
} from "@eee/schemas";

import { PaginationBar } from "@/components/shared/pagination-bar";
import {
  ResearchAreaPicker,
  type ResearchAreaOption,
} from "@/components/shared/research-area-picker";
import { FieldAlert } from "@/components/ui/field-alert";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { DoiLookupBar } from "@/features/papers/components/doi-lookup-bar";
import { StringListField } from "@/features/people/components/string-list-field";
import { useClientTablePage } from "@/features/people/components/use-client-table-page";

export type PublicationDraft = {
  id: string;
  title: string;
  year: string;
  type: ProfilePublicationType;
  quartile: PaperQuartile | "";
  isiQuartile: IsiQuartile | "";
  venue: string;
  doi: string;
  authors: string[];
  abstract: string;
  tags: string;
  url: string;
  mrslAffiliated: boolean;
  /** Research areas for the synced lab paper (MRSL-affiliated only). */
  researchAreaIds: string[];
};

const MAX_PUBLICATIONS = 500;
let draftCounter = 0;

function nextDraftId(): string {
  draftCounter += 1;
  return `pub-new-${draftCounter}`;
}

function emptyDraft(): PublicationDraft {
  return {
    id: nextDraftId(),
    title: "",
    year: String(new Date().getFullYear()),
    type: "journal",
    quartile: "",
    isiQuartile: "",
    venue: "",
    doi: "",
    authors: [],
    abstract: "",
    tags: "",
    url: "",
    mrslAffiliated: false,
    researchAreaIds: [],
  };
}

export function toPublicationDrafts(items: ProfilePublication[] | undefined): PublicationDraft[] {
  if (!Array.isArray(items)) return [];
  return items.map((p, i) => ({
    id: `pub-init-${i}`,
    title: p.title,
    year: String(p.year),
    type: p.type,
    quartile: p.quartile ?? "",
    isiQuartile: p.isiQuartile ?? "",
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
    researchAreaIds: p.researchAreaIds ?? [],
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
      quartile: d.quartile || null,
      isiQuartile: d.isiQuartile || null,
      venue,
      doi,
      authors,
      abstract,
      tags,
      url,
      mrslAffiliated: Boolean(d.mrslAffiliated),
      researchAreaIds: d.mrslAffiliated ? d.researchAreaIds.slice(0, 6) : [],
    });
  }
  return { ok: true, items };
}

type EditorState =
  | { mode: "create"; draft: PublicationDraft }
  | { mode: "edit"; draft: PublicationDraft; index: number }
  | null;

export function ProfilePublicationsEditor({
  items,
  onChange,
  disabled,
  error,
  linkedPapers = [],
  showManualEditor = true,
  areas = [],
}: {
  /** Active research areas offered for MRSL-affiliated publications. */
  areas?: ResearchAreaOption[];
  items: PublicationDraft[];
  onChange: (next: PublicationDraft[]) => void;
  disabled?: boolean;
  error?: string | null;
  /** Published lab papers where this person is a linked author (`authorIds`). */
  linkedPapers?: PaperPublic[];
  /** When false, only the read-only lab papers list is shown. */
  showManualEditor?: boolean;
}) {
  const [editor, setEditor] = useState<EditorState>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [pendingDeleteIndex, setPendingDeleteIndex] = useState<number | null>(null);
  const page = useClientTablePage(items, 10);
  const pendingDelete = pendingDeleteIndex != null ? (items[pendingDeleteIndex] ?? null) : null;

  function requestRemove(index: number) {
    if (disabled) return;
    setEditor(null);
    setModalError(null);
    setPendingDeleteIndex(index);
  }

  function confirmRemove() {
    if (pendingDeleteIndex == null) return;
    onChange(items.filter((_, i) => i !== pendingDeleteIndex));
    setPendingDeleteIndex(null);
  }

  function openCreate() {
    if (items.length >= MAX_PUBLICATIONS || disabled) return;
    setModalError(null);
    setEditor({ mode: "create", draft: emptyDraft() });
  }

  function openEdit(index: number) {
    const pub = items[index];
    if (!pub || disabled) return;
    setModalError(null);
    setEditor({ mode: "edit", draft: { ...pub, authors: [...pub.authors] }, index });
  }

  function patchDraft(patch: Partial<PublicationDraft>) {
    setEditor((prev) => (prev ? { ...prev, draft: { ...prev.draft, ...patch } } : prev));
  }

  function commitEditor() {
    if (!editor) return;
    const title = editor.draft.title.trim();
    const yearStr = editor.draft.year.trim();
    const year = Number(yearStr);
    if (!title) {
      setModalError("Enter a publication title.");
      return;
    }
    if (!Number.isInteger(year) || year < 1950 || year > 2100) {
      setModalError("Enter a valid 4-digit year (1950–2100).");
      return;
    }
    const url = editor.draft.url.trim();
    if (url && !/^https?:\/\//i.test(url)) {
      setModalError("Publisher link must start with https://.");
      return;
    }
    const cleaned: PublicationDraft = {
      ...editor.draft,
      title,
      year: yearStr,
      venue: editor.draft.venue.trim(),
      doi: editor.draft.doi.trim(),
      url,
      authors: editor.draft.authors.map((a) => a.trim()).filter(Boolean),
      abstract: editor.draft.abstract.trim(),
      tags: editor.draft.tags,
    };
    if (editor.mode === "create") {
      const next = [...items, cleaned];
      onChange(next);
      page.goToLastOf(next.length);
    } else {
      onChange(items.map((item, i) => (i === editor.index ? cleaned : item)));
    }
    setEditor(null);
    setModalError(null);
  }

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-col gap-0.5">
          <p className="text-sm font-medium">Lab papers</p>
          <p className="text-muted-foreground text-xs">
            Approved papers from Papers where this person is a linked author. Edit those from Papers
            admin — they also show on the public profile.
          </p>
        </div>
        {linkedPapers.length === 0 ? (
          <p className="text-muted-foreground rounded-lg border border-dashed px-4 py-3 text-xs">
            No approved lab papers linked yet. After a paper is approved, it appears here when this
            person is selected as an author (not only typed as a name).
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-[12rem]">Title</TableHead>
                  <TableHead className="w-20">Year</TableHead>
                  <TableHead className="w-28">Type</TableHead>
                  <TableHead className="min-w-[10rem]">Venue</TableHead>
                  <TableHead className="w-16">
                    <span className="sr-only">Open</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {linkedPapers.map((paper) => (
                  <TableRow key={paper.id}>
                    <TableCell className="max-w-[18rem] truncate font-medium" title={paper.title}>
                      {paper.title}
                    </TableCell>
                    <TableCell className="num text-muted-foreground">{paper.year}</TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {PAPER_TYPE_LABEL[paper.type]}
                    </TableCell>
                    <TableCell
                      className="text-muted-foreground max-w-[14rem] truncate"
                      title={paper.venue ?? undefined}
                    >
                      {paper.venue?.trim() || "—"}
                    </TableCell>
                    <TableCell className="p-1.5 text-right">
                      <Button type="button" size="icon-sm" variant="ghost" asChild>
                        <Link
                          href={`/papers/${paper.id}`}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`Open ${paper.title}`}
                        >
                          <ExternalLink className="size-3.5" />
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      {showManualEditor ? (
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-col gap-0.5">
            <p className="text-sm font-medium">Manual publications</p>
            <p className="text-muted-foreground text-xs">
              Extra CV entries kept on this profile (not the same as lab Papers records).
            </p>
          </div>
          {items.length === 0 ? (
            <p className="text-muted-foreground rounded-lg border border-dashed px-4 py-3 text-xs">
              No manually added publications yet. Click &ldquo;Add publication&rdquo; to list
              journal articles, conference papers, book chapters, theses, or patents.
            </p>
          ) : (
            <>
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="min-w-[12rem]">Title</TableHead>
                      <TableHead className="w-20">Year</TableHead>
                      <TableHead className="w-28">Type</TableHead>
                      <TableHead className="min-w-[10rem]">Venue</TableHead>
                      <TableHead className="w-20">
                        <span className="sr-only">Actions</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {page.pageItems.map((pub, localIndex) => {
                      const i = page.start + localIndex;
                      return (
                        <TableRow
                          key={pub.id}
                          className={disabled ? undefined : "hover:bg-muted/50 cursor-pointer"}
                          tabIndex={disabled ? undefined : 0}
                          aria-label={`Edit publication ${i + 1}`}
                          onClick={() => openEdit(i)}
                          onKeyDown={(e) => {
                            if (disabled) return;
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              openEdit(i);
                            }
                          }}
                        >
                          <TableCell
                            className="max-w-[18rem] truncate font-medium"
                            title={pub.title || undefined}
                          >
                            {pub.title.trim() || (
                              <span className="text-muted-foreground font-normal">
                                Untitled publication
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="num text-muted-foreground">
                            {pub.year || "—"}
                          </TableCell>
                          <TableCell className="text-muted-foreground text-xs">
                            {PROFILE_PUBLICATION_TYPE_LABEL[pub.type]}
                          </TableCell>
                          <TableCell
                            className="text-muted-foreground max-w-[14rem] truncate"
                            title={pub.venue || undefined}
                          >
                            {pub.venue.trim() || "—"}
                          </TableCell>
                          <TableCell className="p-1.5">
                            <div className="flex items-center justify-end gap-0.5">
                              <Button
                                type="button"
                                size="icon-sm"
                                variant="ghost"
                                disabled={disabled}
                                aria-label={`Edit publication ${i + 1}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEdit(i);
                                }}
                              >
                                <Pencil className="size-3.5" />
                              </Button>
                              <Button
                                type="button"
                                size="icon-sm"
                                variant="ghost"
                                className="text-muted-foreground hover:text-destructive"
                                disabled={disabled}
                                aria-label={`Remove publication ${i + 1}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  requestRemove(i);
                                }}
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
              {items.length > page.pageSize || page.pageIndex > 0 ? (
                <PaginationBar
                  pageIndex={page.pageIndex}
                  pageSize={page.pageSize}
                  range={page.range}
                  hasPrev={page.hasPrev}
                  hasNext={page.hasNext}
                  onPrev={page.goPrev}
                  onNext={page.goNext}
                  onPageSize={page.setPageSize}
                />
              ) : null}
            </>
          )}
          {error ? <FieldAlert>{error}</FieldAlert> : null}
          {items.length < MAX_PUBLICATIONS ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full sm:w-fit"
              disabled={disabled}
              onClick={openCreate}
            >
              <Plus className="size-4" /> Add publication
            </Button>
          ) : null}
        </div>
      ) : null}

      <Dialog
        open={pendingDeleteIndex != null}
        onOpenChange={(open) => {
          if (!open) setPendingDeleteIndex(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Remove publication?</DialogTitle>
            <DialogDescription>
              {pendingDelete?.title.trim()
                ? `“${pendingDelete.title.trim()}” will be removed from this list. It stays removed after you save your profile.`
                : "This publication will be removed from this list. It stays removed after you save your profile."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:justify-end">
            <Button type="button" variant="ghost" onClick={() => setPendingDeleteIndex(null)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" disabled={disabled} onClick={confirmRemove}>
              Remove
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={editor != null}
        onOpenChange={(open) => {
          if (!open) {
            setEditor(null);
            setModalError(null);
          }
        }}
      >
        <DialogContent className="flex max-h-[min(90vh,40rem)] max-w-2xl flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="border-b px-6 py-4">
            <DialogTitle>
              {editor?.mode === "edit" ? "Edit publication" : "Add publication"}
            </DialogTitle>
            <DialogDescription>
              Fill in the details below. They stay on this profile until you click Save changes.
            </DialogDescription>
          </DialogHeader>
          {editor ? (
            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
              <PublicationFields
                draft={editor.draft}
                areas={areas}
                disabled={disabled}
                onChange={patchDraft}
              />
              {modalError ? <FieldAlert>{modalError}</FieldAlert> : null}
            </div>
          ) : null}
          <DialogFooter className="flex-col gap-2 border-t px-6 py-4 sm:flex-row sm:justify-end sm:gap-2">
            {editor?.mode === "edit" ? (
              <Button
                type="button"
                variant="destructive"
                className="w-full sm:mr-auto sm:w-auto"
                disabled={disabled}
                onClick={() => requestRemove(editor.index)}
              >
                Delete
              </Button>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              className="w-full sm:w-auto"
              onClick={() => {
                setEditor(null);
                setModalError(null);
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="press w-full sm:w-auto"
              disabled={disabled}
              onClick={commitEditor}
            >
              {editor?.mode === "edit" ? "Update" : "Add to list"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PublicationFields({
  draft,
  areas,
  disabled,
  onChange,
}: {
  draft: PublicationDraft;
  areas: ResearchAreaOption[];
  disabled?: boolean;
  onChange: (patch: Partial<PublicationDraft>) => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <DoiLookupBar
        compact
        initialValue={draft.doi}
        disabled={disabled}
        onApply={(meta) => {
          onChange({
            ...(meta.title ? { title: meta.title } : {}),
            ...(meta.year ? { year: String(meta.year) } : {}),
            ...(meta.venue ? { venue: meta.venue } : {}),
            ...(meta.type ? { type: meta.type } : {}),
            ...(meta.quartile ? { quartile: meta.quartile } : {}),
            ...(meta.isiQuartile ? { isiQuartile: meta.isiQuartile } : {}),
            ...(meta.doi ? { doi: meta.doi } : {}),
            ...(meta.externalUrl ? { url: meta.externalUrl } : {}),
            ...(meta.abstract ? { abstract: meta.abstract } : {}),
            ...(meta.authors.length > 0 ? { authors: meta.authors } : {}),
          });
        }}
      />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`pub-title-${draft.id}`}>Title</Label>
        <Input
          id={`pub-title-${draft.id}`}
          value={draft.title}
          maxLength={400}
          disabled={disabled}
          placeholder="Full title of the paper or publication"
          onChange={(e) => onChange({ title: e.target.value })}
        />
      </div>

      <div className="grid items-end gap-3 sm:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`pub-type-${draft.id}`}>Type</Label>
          <Select
            value={draft.type}
            disabled={disabled}
            onValueChange={(v) => onChange({ type: v as ProfilePublicationType })}
          >
            <SelectTrigger id={`pub-type-${draft.id}`} className="w-full">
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
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`pub-isi-${draft.id}`}>ISI quartile (optional)</Label>
          <Select
            value={draft.isiQuartile || "none"}
            disabled={disabled}
            onValueChange={(v) => onChange({ isiQuartile: v === "none" ? "" : (v as IsiQuartile) })}
          >
            <SelectTrigger id={`pub-isi-${draft.id}`} className="w-full">
              <SelectValue placeholder="None" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">None / Not in ISI</SelectItem>
              {isiQuartile.options.map((q) => (
                <SelectItem key={q} value={q}>
                  {ISI_QUARTILE_LABEL[q]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`pub-quartile-${draft.id}`}>Scopus quartile (optional)</Label>
          <Select
            value={draft.quartile || "none"}
            disabled={disabled}
            onValueChange={(v) => onChange({ quartile: v === "none" ? "" : (v as PaperQuartile) })}
          >
            <SelectTrigger id={`pub-quartile-${draft.id}`} className="w-full">
              <SelectValue placeholder="None" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">None / Not in Scopus</SelectItem>
              {paperQuartile.options.map((q) => (
                <SelectItem key={q} value={q}>
                  {PAPER_QUARTILE_LABEL[q]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,6.5rem)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`pub-year-${draft.id}`}>Year</Label>
          <Input
            id={`pub-year-${draft.id}`}
            type="text"
            inputMode="numeric"
            maxLength={4}
            className="num"
            value={draft.year}
            disabled={disabled}
            placeholder="2026"
            onChange={(e) => onChange({ year: e.target.value.replace(/\D+/g, "").slice(0, 4) })}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`pub-venue-${draft.id}`} className="truncate">
            Venue
          </Label>
          <Input
            id={`pub-venue-${draft.id}`}
            value={draft.venue}
            maxLength={240}
            disabled={disabled}
            placeholder="Journal, conference, or patent office"
            onChange={(e) => onChange({ venue: e.target.value })}
          />
        </div>
      </div>

      <div className="grid items-end gap-3 sm:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`pub-doi-${draft.id}`}>DOI (optional)</Label>
          <Input
            id={`pub-doi-${draft.id}`}
            className="num"
            value={draft.doi}
            maxLength={120}
            disabled={disabled}
            placeholder="10.1109/..."
            onChange={(e) => onChange({ doi: e.target.value })}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`pub-url-${draft.id}`}>Publisher link (optional)</Label>
          <Input
            id={`pub-url-${draft.id}`}
            type="url"
            inputMode="url"
            value={draft.url}
            maxLength={500}
            disabled={disabled}
            placeholder="https://..."
            onChange={(e) => onChange({ url: e.target.value })}
          />
        </div>
      </div>

      <StringListField
        label="Authors (optional)"
        description="Add each author in order. Press Enter or click Add author for more."
        values={draft.authors}
        onChange={(next) => onChange({ authors: next })}
        placeholder="e.g. M. A. Azadi"
        addLabel="Add author"
        max={30}
        maxLength={120}
        disabled={disabled}
      />

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`pub-tags-${draft.id}`}>Keywords / tags (optional)</Label>
        <Input
          id={`pub-tags-${draft.id}`}
          value={draft.tags}
          maxLength={600}
          disabled={disabled}
          placeholder="DFT, Perovskites, Solar cells (comma-separated)"
          onChange={(e) => onChange({ tags: e.target.value })}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`pub-abstract-${draft.id}`}>Abstract (optional)</Label>
        <Textarea
          id={`pub-abstract-${draft.id}`}
          rows={3}
          maxLength={5000}
          value={draft.abstract}
          disabled={disabled}
          placeholder="Short summary of the paper's key findings"
          onChange={(e) => onChange({ abstract: e.target.value })}
        />
      </div>

      <label className="has-[[data-state=checked]]:border-primary/50 has-[[data-state=checked]]:bg-primary/5 flex cursor-pointer items-start gap-2.5 rounded-lg border px-3.5 py-2.5">
        <Checkbox
          id={`pub-mrsl-${draft.id}`}
          className="mt-0.5"
          checked={draft.mrslAffiliated}
          disabled={disabled}
          onCheckedChange={(v) => onChange({ mrslAffiliated: v === true })}
        />
        <span className="flex flex-col gap-0.5">
          <span className="text-sm font-medium leading-none">MRSL affiliated</span>
          <span className="text-muted-foreground text-xs">
            Check this to feature this publication in the public MRSL Publications section
            (/papers).
          </span>
        </span>
      </label>

      {draft.mrslAffiliated && areas.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <Label>Research areas (optional)</Label>
          <p className="text-muted-foreground text-xs">
            The lab paper is listed under these areas and counted on their cards.
          </p>
          <ResearchAreaPicker
            areas={areas}
            value={draft.researchAreaIds}
            disabled={disabled}
            onChange={(next) => onChange({ researchAreaIds: next })}
          />
        </div>
      ) : null}
    </div>
  );
}
