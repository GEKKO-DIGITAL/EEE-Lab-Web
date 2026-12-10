"use client";

import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  Globe2,
  Landmark,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";

import type { CollaborationScope } from "@eee/schemas";

import { PaginationBar } from "@/components/shared/pagination-bar";
import { Button } from "@/components/ui/button";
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
import { useClientTablePage } from "@/features/people/components/use-client-table-page";

export type PartnerDraft = {
  id: string;
  name: string;
  url: string;
  scope: CollaborationScope;
};

export const MAX_PARTNERS = 48;

const URL_PATTERN = /^https?:\/\/.+/i;

function makePartnerId() {
  return `partner-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function toPartnerDrafts(
  partners: Array<{ name: string; url?: string; scope?: CollaborationScope }> | undefined,
): PartnerDraft[] {
  return (partners ?? []).map((p, i) => ({
    id: `partner-init-${i}`,
    name: p.name ?? "",
    url: p.url ?? "",
    scope: p.scope ?? "international",
  }));
}

function validatePartnerDraft(name: string, url: string): { name?: string; url?: string } {
  const errors: { name?: string; url?: string } = {};
  const trimmedName = name.trim();
  const trimmedUrl = url.trim();
  if (!trimmedName) {
    errors.name = "Enter the institution, lab, or partner name.";
  } else if (trimmedName.length > 120) {
    errors.name = "Keep the name under 120 characters.";
  }
  if (trimmedUrl) {
    if (!URL_PATTERN.test(trimmedUrl)) {
      errors.url = "Enter a full URL starting with https:// or http://";
    } else {
      try {
        new URL(trimmedUrl);
      } catch {
        errors.url = "Enter a valid website URL.";
      }
    }
  }
  return errors;
}

export function CollaboratorsEditor({
  scope,
  partners,
  totalCount,
  onChange,
  disabled,
}: {
  scope: CollaborationScope;
  partners: PartnerDraft[];
  totalCount: number;
  onChange: (nextAll: PartnerDraft[]) => void;
  disabled?: boolean;
}) {
  const scoped = partners.filter((p) => p.scope === scope);
  const page = useClientTablePage(scoped, 10);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [draftUrl, setDraftUrl] = useState("");
  const [draftScope, setDraftScope] = useState<CollaborationScope>(scope);
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; url?: string }>({});

  const isNational = scope === "national";
  const Icon = isNational ? Landmark : Globe2;
  const scopeTitle = isNational ? "National collaborator" : "International collaborator";
  const placeholderName = isNational
    ? "e.g. University of Chittagong"
    : "e.g. Hokkaido University, Japan";
  const placeholderUrl = isNational ? "https://cu.ac.bd" : "https://www.global.hokudai.ac.jp";

  function openAdd() {
    if (totalCount >= MAX_PARTNERS) return;
    setEditingId(null);
    setDraftName("");
    setDraftUrl("");
    setDraftScope(scope);
    setFieldErrors({});
    setDialogOpen(true);
  }

  function openEdit(item: PartnerDraft) {
    setEditingId(item.id);
    setDraftName(item.name);
    setDraftUrl(item.url);
    setDraftScope(item.scope);
    setFieldErrors({});
    setDialogOpen(true);
  }

  function handleSaveDraft() {
    const errors = validatePartnerDraft(draftName, draftUrl);
    if (errors.name || errors.url) {
      setFieldErrors(errors);
      return;
    }
    const cleanName = draftName.trim();
    const cleanUrl = draftUrl.trim();
    if (editingId) {
      onChange(
        partners.map((p) =>
          p.id === editingId ? { ...p, name: cleanName, url: cleanUrl, scope: draftScope } : p,
        ),
      );
    } else {
      const nextAll = [
        ...partners,
        { id: makePartnerId(), name: cleanName, url: cleanUrl, scope: draftScope },
      ];
      onChange(nextAll);
      if (draftScope === scope) {
        page.goToLastOf(scoped.length + 1);
      }
    }
    setDialogOpen(false);
  }

  function removeItem(id: string) {
    onChange(partners.filter((p) => p.id !== id));
  }

  function moveWithinScope(id: string, delta: -1 | 1) {
    const pos = scoped.findIndex((p) => p.id === id);
    const targetPos = pos + delta;
    if (pos < 0 || targetPos < 0 || targetPos >= scoped.length) return;
    const reorderedScope = [...scoped];
    const [moved] = reorderedScope.splice(pos, 1);
    reorderedScope.splice(targetPos, 0, moved!);
    const otherScope = partners.filter((p) => p.scope !== scope);
    onChange(
      scope === "national"
        ? [...reorderedScope, ...otherScope]
        : [...otherScope, ...reorderedScope],
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-muted-foreground flex items-center gap-2 text-xs">
          <Icon className="text-primary size-3.5 shrink-0" aria-hidden="true" />
          <span>
            {scoped.length} {scoped.length === 1 ? "partner" : "partners"} listed
          </span>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full sm:w-auto"
          disabled={disabled || totalCount >= MAX_PARTNERS}
          onClick={openAdd}
        >
          <Plus className="size-4" /> Add {isNational ? "national" : "international"} partner
        </Button>
      </div>

      {scoped.length === 0 ? (
        <div className="text-muted-foreground rounded-lg border border-dashed px-4 py-6 text-center text-xs">
          No {isNational ? "national" : "international"} collaborators added yet. The home page will
          display an open collaboration invitation until partners are added.
        </div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">#</TableHead>
                  <TableHead>Partner</TableHead>
                  <TableHead className="hidden md:table-cell">Website</TableHead>
                  <TableHead className="w-[8.5rem] text-right">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {page.pageItems.map((item, localIndex) => {
                  const index = page.start + localIndex;
                  const canMoveUp = index > 0;
                  const canMoveDown = index < scoped.length - 1;
                  return (
                    <TableRow key={item.id}>
                      <TableCell className="num text-muted-foreground align-middle text-xs">
                        {index + 1}
                      </TableCell>
                      <TableCell className="max-w-[16rem] py-2.5 sm:max-w-[24rem]">
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <span className="truncate text-sm font-medium">{item.name}</span>
                          {item.url ? (
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary inline-flex w-fit max-w-full items-center gap-1 truncate text-xs hover:underline md:hidden"
                            >
                              <span className="truncate">
                                {item.url.replace(/^https?:\/\//i, "")}
                              </span>
                              <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
                            </a>
                          ) : (
                            <span className="text-muted-foreground text-xs md:hidden">No link</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="hidden max-w-[18rem] py-2.5 md:table-cell">
                        {item.url ? (
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-primary inline-flex max-w-full items-center gap-1 truncate text-xs hover:underline"
                            title={item.url}
                          >
                            <span className="truncate">
                              {item.url.replace(/^https?:\/\//i, "")}
                            </span>
                            <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
                          </a>
                        ) : (
                          <span className="text-muted-foreground text-xs">—</span>
                        )}
                      </TableCell>
                      <TableCell className="py-2 text-right align-middle">
                        <div className="inline-flex items-center justify-end gap-0.5">
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            disabled={disabled || !canMoveUp}
                            aria-label={`Move ${item.name} up`}
                            onClick={() => moveWithinScope(item.id, -1)}
                          >
                            <ArrowUp className="size-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            disabled={disabled || !canMoveDown}
                            aria-label={`Move ${item.name} down`}
                            onClick={() => moveWithinScope(item.id, 1)}
                          >
                            <ArrowDown className="size-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            disabled={disabled}
                            aria-label={`Edit ${item.name}`}
                            onClick={() => openEdit(item)}
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            className="text-muted-foreground hover:text-destructive"
                            disabled={disabled}
                            aria-label={`Remove ${item.name}`}
                            onClick={() => removeItem(item.id)}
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
          {scoped.length > page.pageSize || page.pageIndex > 0 ? (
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

      {totalCount >= MAX_PARTNERS ? (
        <p className="text-muted-foreground text-xs">
          Maximum of {MAX_PARTNERS} total collaborators reached.
        </p>
      ) : null}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingId ? `Edit ${scopeTitle.toLowerCase()}` : `Add ${scopeTitle.toLowerCase()}`}
            </DialogTitle>
            <DialogDescription>
              Enter the partner institution, lab, or researcher name and an optional website link.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-1">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`partner-name-${scope}`}>Institution / Partner name</Label>
              <Input
                id={`partner-name-${scope}`}
                value={draftName}
                maxLength={120}
                placeholder={placeholderName}
                onChange={(e) => {
                  setDraftName(e.target.value);
                  if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: undefined }));
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleSaveDraft();
                  }
                }}
              />
              {fieldErrors.name ? (
                <p className="text-destructive text-xs">{fieldErrors.name}</p>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`partner-url-${scope}`}>Website URL (optional)</Label>
              <Input
                id={`partner-url-${scope}`}
                type="url"
                inputMode="url"
                value={draftUrl}
                maxLength={500}
                placeholder={placeholderUrl}
                onChange={(e) => {
                  setDraftUrl(e.target.value);
                  if (fieldErrors.url) setFieldErrors((prev) => ({ ...prev, url: undefined }));
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleSaveDraft();
                  }
                }}
              />
              {fieldErrors.url ? (
                <p className="text-destructive text-xs">{fieldErrors.url}</p>
              ) : (
                <p className="text-muted-foreground text-xs">
                  Include https:// — displayed as a clickable link on the home page.
                </p>
              )}
            </div>

            {editingId ? (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`partner-scope-${scope}`}>Category</Label>
                <Select
                  value={draftScope}
                  onValueChange={(v) => setDraftScope(v as CollaborationScope)}
                >
                  <SelectTrigger id={`partner-scope-${scope}`} className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="national">National collaboration</SelectItem>
                    <SelectItem value="international">International collaboration</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            ) : null}
          </div>
          <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-end sm:gap-2">
            <Button
              type="button"
              variant="ghost"
              className="w-full sm:w-auto"
              onClick={() => setDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button type="button" className="press w-full sm:w-auto" onClick={handleSaveDraft}>
              {editingId ? "Update partner" : "Add partner"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
