"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";

import type {
  GuideResource,
  HardwareResource,
  ResourceLicenseType,
  SoftwareResource,
} from "@eee/schemas";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldAlert } from "@/components/ui/field-alert";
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
import { RESOURCE_LICENSE_LABEL } from "@/features/site/resources-defaults";

const URL_PATTERN = /^https?:\/\/.+/i;

function isValidOptionalUrl(raw: string): boolean {
  const v = raw.trim();
  if (!v) return true;
  if (!URL_PATTERN.test(v)) return false;
  try {
    new URL(v);
    return true;
  } catch {
    return false;
  }
}

function moveItem<T>(list: T[], index: number, delta: -1 | 1): T[] {
  const nextIndex = index + delta;
  if (nextIndex < 0 || nextIndex >= list.length) return list;
  const copy = [...list];
  const [moved] = copy.splice(index, 1);
  copy.splice(nextIndex, 0, moved!);
  return copy;
}

export function SoftwareEditor({
  items,
  onChange,
  disabled,
}: {
  items: SoftwareResource[];
  onChange: (next: SoftwareResource[]) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [editIdx, setEditIdx] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [license, setLicense] = useState<ResourceLicenseType>("open-source");
  const [description, setDescription] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

  function openAdd() {
    setEditIdx(null);
    setName("");
    setCategory("");
    setLicense("open-source");
    setDescription("");
    setUrl("");
    setError(null);
    setOpen(true);
  }

  function openEdit(idx: number) {
    const cur = items[idx]!;
    setEditIdx(idx);
    setName(cur.name);
    setCategory(cur.category);
    setLicense(cur.license);
    setDescription(cur.description);
    setUrl(cur.url ?? "");
    setError(null);
    setOpen(true);
  }

  function save() {
    if (!name.trim()) {
      setError("Enter the software or package name.");
      return;
    }
    if (!isValidOptionalUrl(url)) {
      setError("Documentation URL must start with https:// or http://");
      return;
    }
    const entry: SoftwareResource = {
      name: name.trim(),
      category: category.trim(),
      license,
      description: description.trim(),
      url: url.trim(),
    };
    if (editIdx !== null) {
      onChange(items.map((it, i) => (i === editIdx ? entry : it)));
    } else {
      onChange([...items, entry]);
    }
    setOpen(false);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-muted-foreground text-xs">
          {items.length > 0
            ? `${items.length} custom ${items.length === 1 ? "tool" : "tools"} saved`
            : "Using default MRSL software list until you add custom entries."}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || items.length >= 32}
          onClick={openAdd}
        >
          <Plus className="size-4" /> Add software
        </Button>
      </div>

      {items.length > 0 ? (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Software</TableHead>
                <TableHead className="hidden sm:table-cell">License</TableHead>
                <TableHead className="w-[8.5rem] text-right">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item, idx) => (
                <TableRow key={`${item.name}-${idx}`}>
                  <TableCell className="py-2.5">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-sm font-medium">{item.name}</span>
                      <span className="text-muted-foreground text-xs">
                        {[item.category, item.description].filter(Boolean).join(" · ") || "—"}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="hidden py-2.5 text-xs sm:table-cell">
                    {RESOURCE_LICENSE_LABEL[item.license]}
                  </TableCell>
                  <TableCell className="py-2 text-right">
                    <RowActions
                      label={item.name}
                      canUp={idx > 0}
                      canDown={idx < items.length - 1}
                      disabled={disabled}
                      onUp={() => onChange(moveItem(items, idx, -1))}
                      onDown={() => onChange(moveItem(items, idx, 1))}
                      onEdit={() => openEdit(idx)}
                      onRemove={() => onChange(items.filter((_, i) => i !== idx))}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : null}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editIdx !== null ? "Edit software" : "Add software"}</DialogTitle>
            <DialogDescription>
              Simulation codes, licensed packages, or open-source analysis tools shown on
              /resources.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3.5 py-1">
            {error ? <FieldAlert>{error}</FieldAlert> : null}
            <div className="flex flex-col gap-1.5">
              <Label>Name</Label>
              <Input
                value={name}
                maxLength={80}
                placeholder="e.g. Quantum ESPRESSO"
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label>Category</Label>
                <Input
                  value={category}
                  maxLength={60}
                  placeholder="e.g. First-Principles DFT"
                  onChange={(e) => setCategory(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>License</Label>
                <Select value={license} onValueChange={(v) => setLicense(v as ResourceLicenseType)}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="open-source">Open Source</SelectItem>
                    <SelectItem value="licensed">Licensed</SelectItem>
                    <SelectItem value="academic">Academic</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Short description</Label>
              <Textarea
                rows={3}
                maxLength={260}
                value={description}
                placeholder="What MRSL teams use this tool for."
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Official URL (optional)</Label>
              <Input
                type="url"
                maxLength={500}
                value={url}
                placeholder="https://www.quantum-espresso.org/"
                onChange={(e) => setUrl(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="button" className="press" onClick={save}>
              {editIdx !== null ? "Update" : "Add"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function HardwareEditor({
  items,
  onChange,
  disabled,
}: {
  items: HardwareResource[];
  onChange: (next: HardwareResource[]) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [editIdx, setEditIdx] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [specs, setSpecs] = useState("");
  const [role, setRole] = useState("");
  const [error, setError] = useState<string | null>(null);

  function openAdd() {
    setEditIdx(null);
    setName("");
    setSpecs("");
    setRole("");
    setError(null);
    setOpen(true);
  }

  function openEdit(idx: number) {
    const cur = items[idx]!;
    setEditIdx(idx);
    setName(cur.name);
    setSpecs(cur.specs);
    setRole(cur.role);
    setError(null);
    setOpen(true);
  }

  function save() {
    if (!name.trim()) {
      setError("Enter the workstation or cluster name.");
      return;
    }
    const entry: HardwareResource = {
      name: name.trim(),
      specs: specs.trim(),
      role: role.trim(),
    };
    if (editIdx !== null) {
      onChange(items.map((it, i) => (i === editIdx ? entry : it)));
    } else {
      onChange([...items, entry]);
    }
    setOpen(false);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-muted-foreground text-xs">
          {items.length > 0
            ? `${items.length} custom compute ${items.length === 1 ? "entry" : "entries"} saved`
            : "Using default MRSL compute summary until you add exact hardware specs."}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || items.length >= 16}
          onClick={openAdd}
        >
          <Plus className="size-4" /> Add hardware
        </Button>
      </div>

      {items.length > 0 ? (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Facility / Node</TableHead>
                <TableHead className="w-[8.5rem] text-right">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item, idx) => (
                <TableRow key={`${item.name}-${idx}`}>
                  <TableCell className="py-2.5">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-sm font-medium">{item.name}</span>
                      <span className="text-muted-foreground text-xs">
                        {item.specs || item.role || "—"}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="py-2 text-right">
                    <RowActions
                      label={item.name}
                      canUp={idx > 0}
                      canDown={idx < items.length - 1}
                      disabled={disabled}
                      onUp={() => onChange(moveItem(items, idx, -1))}
                      onDown={() => onChange(moveItem(items, idx, 1))}
                      onEdit={() => openEdit(idx)}
                      onRemove={() => onChange(items.filter((_, i) => i !== idx))}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : null}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editIdx !== null ? "Edit hardware" : "Add hardware"}</DialogTitle>
            <DialogDescription>
              Workstation specs, GPU/CPU servers, or partner HPC allocations shown on /resources.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3.5 py-1">
            {error ? <FieldAlert>{error}</FieldAlert> : null}
            <div className="flex flex-col gap-1.5">
              <Label>Name</Label>
              <Input
                value={name}
                maxLength={100}
                placeholder="e.g. MRSL Xeon Simulation Node"
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Specifications</Label>
              <Input
                value={specs}
                maxLength={240}
                placeholder="e.g. Dual Xeon 40-core · 128 GB ECC RAM · 4 TB NVMe"
                onChange={(e) => setSpecs(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Primary workload</Label>
              <Textarea
                rows={2}
                maxLength={160}
                value={role}
                placeholder="What calculations run on this machine."
                onChange={(e) => setRole(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="button" className="press" onClick={save}>
              {editIdx !== null ? "Update" : "Add"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function GuidesEditor({
  items,
  onChange,
  disabled,
}: {
  items: GuideResource[];
  onChange: (next: GuideResource[]) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [editIdx, setEditIdx] = useState<number | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

  function openAdd() {
    setEditIdx(null);
    setTitle("");
    setCategory("");
    setDescription("");
    setUrl("");
    setError(null);
    setOpen(true);
  }

  function openEdit(idx: number) {
    const cur = items[idx]!;
    setEditIdx(idx);
    setTitle(cur.title);
    setCategory(cur.category);
    setDescription(cur.description);
    setUrl(cur.url ?? "");
    setError(null);
    setOpen(true);
  }

  function save() {
    if (!title.trim()) {
      setError("Enter the guide or template title.");
      return;
    }
    if (!isValidOptionalUrl(url)) {
      setError("Resource link must start with https:// or http://");
      return;
    }
    const entry: GuideResource = {
      title: title.trim(),
      category: category.trim(),
      description: description.trim(),
      url: url.trim(),
    };
    if (editIdx !== null) {
      onChange(items.map((it, i) => (i === editIdx ? entry : it)));
    } else {
      onChange([...items, entry]);
    }
    setOpen(false);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-muted-foreground text-xs">
          {items.length > 0
            ? `${items.length} custom ${items.length === 1 ? "guide" : "guides"} saved`
            : "Using default MRSL template placeholders until you add links (Overleaf, GitHub, Drive)."}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || items.length >= 24}
          onClick={openAdd}
        >
          <Plus className="size-4" /> Add guide / template
        </Button>
      </div>

      {items.length > 0 ? (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Title</TableHead>
                <TableHead className="hidden sm:table-cell">Link</TableHead>
                <TableHead className="w-[8.5rem] text-right">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item, idx) => (
                <TableRow key={`${item.title}-${idx}`}>
                  <TableCell className="py-2.5">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-sm font-medium">{item.title}</span>
                      <span className="text-muted-foreground text-xs">
                        {item.category || "Guide"}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="hidden py-2.5 text-xs sm:table-cell">
                    {item.url ? (
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary inline-flex items-center gap-1 hover:underline"
                      >
                        Link <ExternalLink className="size-3" />
                      </a>
                    ) : (
                      <span className="text-muted-foreground">Members only</span>
                    )}
                  </TableCell>
                  <TableCell className="py-2 text-right">
                    <RowActions
                      label={item.title}
                      canUp={idx > 0}
                      canDown={idx < items.length - 1}
                      disabled={disabled}
                      onUp={() => onChange(moveItem(items, idx, -1))}
                      onDown={() => onChange(moveItem(items, idx, 1))}
                      onEdit={() => openEdit(idx)}
                      onRemove={() => onChange(items.filter((_, i) => i !== idx))}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : null}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editIdx !== null ? "Edit guide or template" : "Add guide or template"}
            </DialogTitle>
            <DialogDescription>
              Link to an Overleaf thesis template, GitHub plotting repo, or shared Google Drive
              guide.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3.5 py-1">
            {error ? <FieldAlert>{error}</FieldAlert> : null}
            <div className="flex flex-col gap-1.5">
              <Label>Title</Label>
              <Input
                value={title}
                maxLength={120}
                placeholder="e.g. IIUC EEE LaTeX Thesis Template"
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Category</Label>
              <Input
                value={category}
                maxLength={60}
                placeholder="e.g. Template, Scripts, Writing Guide"
                onChange={(e) => setCategory(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Description</Label>
              <Textarea
                rows={3}
                maxLength={240}
                value={description}
                placeholder="What this template or guide covers."
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>External URL (optional)</Label>
              <Input
                type="url"
                maxLength={500}
                value={url}
                placeholder="https://github.com/… or https://www.overleaf.com/…"
                onChange={(e) => setUrl(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="button" className="press" onClick={save}>
              {editIdx !== null ? "Update" : "Add"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function RowActions({
  label,
  canUp,
  canDown,
  disabled,
  onUp,
  onDown,
  onEdit,
  onRemove,
}: {
  label: string;
  canUp: boolean;
  canDown: boolean;
  disabled?: boolean;
  onUp: () => void;
  onDown: () => void;
  onEdit: () => void;
  onRemove: () => void;
}) {
  return (
    <div className="inline-flex items-center justify-end gap-0.5">
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        disabled={disabled || !canUp}
        aria-label={`Move ${label} up`}
        onClick={onUp}
      >
        <ArrowUp className="size-3.5" />
      </Button>
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        disabled={disabled || !canDown}
        aria-label={`Move ${label} down`}
        onClick={onDown}
      >
        <ArrowDown className="size-3.5" />
      </Button>
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        disabled={disabled}
        aria-label={`Edit ${label}`}
        onClick={onEdit}
      >
        <Pencil className="size-3.5" />
      </Button>
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        className="text-muted-foreground hover:text-destructive"
        disabled={disabled}
        aria-label={`Remove ${label}`}
        onClick={onRemove}
      >
        <Trash2 className="size-3.5" />
      </Button>
    </div>
  );
}
