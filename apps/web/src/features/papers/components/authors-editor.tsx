"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Link2,
  Loader2,
  Plus,
  Search,
  Unlink2,
  UserPlus,
  X,
} from "lucide-react";

import type { PersonType } from "@eee/schemas";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { PERSON_TYPE_LABEL } from "@/features/people/labels";
import { useDebounced } from "@/hooks/use-debounced";
import type { ActionResult } from "@/lib/errors/action-result";
import { cn } from "@/lib/utils";

export type AuthorRow = {
  key: string;
  personId: string | null;
  name: string;
  corresponding: boolean;
};

type MemberHit = {
  id: string;
  fullName: string;
  slug: string;
  type: PersonType;
  mentor: boolean;
  batch: string | null;
  studentId: string | null;
  designation: string | null;
};

let seq = 0;
const nextKey = () => `a${Date.now().toString(36)}${(seq++).toString(36)}`;
export const newAuthor = (init: Partial<AuthorRow>): AuthorRow => ({
  key: nextKey(),
  personId: null,
  name: "",
  corresponding: false,
  ...init,
});

function memberMeta(m: MemberHit): string {
  const role = m.mentor ? "Mentor" : PERSON_TYPE_LABEL[m.type];
  const extra =
    m.type === "teacher" || m.type === "staff"
      ? m.designation
      : [m.batch ? `Batch ${m.batch}` : null, m.studentId].filter(Boolean).join(" · ");
  return [role, extra].filter(Boolean).join(" · ");
}

async function searchMembers(q: string, signal?: AbortSignal): Promise<MemberHit[]> {
  const sp = new URLSearchParams({ limit: "8" });
  if (q.trim()) sp.set("q", q.trim());
  const res = await fetch(`/api/portal/people/search?${sp}`, {
    credentials: "same-origin",
    signal,
  });
  const json = (await res.json()) as ActionResult<{ items: MemberHit[] }>;
  if (!json.ok) return [];
  return json.data.items;
}

/**
 * Single-query member search popover used both for adding new authors and
 * tagging an already-imported (DOI) author row in place without losing order.
 */
function MemberSearchPopover({
  open,
  onOpenChange,
  initialQuery = "",
  excludePersonIds,
  allowExternal = false,
  onPickMember,
  onAddExternal,
  trigger,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initialQuery?: string;
  excludePersonIds: Set<string>;
  allowExternal?: boolean;
  onPickMember: (member: MemberHit) => void;
  onAddExternal?: (name: string) => void;
  trigger: React.ReactNode;
}) {
  const [q, setQ] = useState(initialQuery);
  const debounced = useDebounced(q, 250);
  const { data, isFetching } = useQuery({
    queryKey: ["portal", "people-search", debounced],
    queryFn: ({ signal }) => searchMembers(debounced, signal),
    enabled: open,
    staleTime: 60_000,
  });

  const trimmed = q.trim();
  const hits = (data ?? []).filter((m) => !excludePersonIds.has(m.id));

  return (
    <Popover
      modal
      open={open}
      onOpenChange={(next) => {
        if (next) setQ(initialQuery);
        onOpenChange(next);
      }}
    >
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent className="w-[min(24rem,calc(100vw-2rem))] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="Search MRSL member by name or student ID…"
            value={q}
            onValueChange={setQ}
          />
          <CommandList>
            {isFetching && hits.length === 0 ? (
              <div className="text-muted-foreground flex items-center justify-center gap-2 py-5 text-xs">
                <Loader2 className="size-3.5 animate-spin" /> Searching MRSL directory…
              </div>
            ) : null}
            {!isFetching && hits.length === 0 && !allowExternal ? (
              <CommandEmpty>No MRSL members match “{trimmed || "…"}”.</CommandEmpty>
            ) : null}
            {hits.length > 0 ? (
              <CommandGroup heading="MRSL members (will be tagged & notified)">
                {hits.map((m) => (
                  <CommandItem
                    key={m.id}
                    value={m.id}
                    onSelect={() => {
                      onPickMember(m);
                      setQ("");
                      onOpenChange(false);
                    }}
                  >
                    <Check className="text-primary size-3.5 shrink-0 opacity-70" />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate font-medium">{m.fullName}</span>
                      <span className="text-muted-foreground truncate text-xs">
                        {memberMeta(m)}
                      </span>
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}
            {allowExternal && trimmed.length >= 2 && onAddExternal ? (
              <CommandGroup heading="Not in MRSL?">
                <CommandItem
                  value={`__ext__${trimmed}`}
                  onSelect={() => {
                    onAddExternal(trimmed);
                    setQ("");
                    onOpenChange(false);
                  }}
                >
                  <Plus className="size-3.5 shrink-0" />
                  <span className="truncate">
                    Add <span className="font-medium">“{trimmed}”</span> as external co-author
                  </span>
                </CommandItem>
              </CommandGroup>
            ) : null}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/**
 * Ordered author list with a unified MRSL member search bar + external fallback,
 * plus in-place member tagging for DOI-imported authors.
 */
export function AuthorsEditor({
  value,
  onChange,
  disabled,
}: {
  value: AuthorRow[];
  onChange: (v: AuthorRow[]) => void;
  disabled?: boolean;
}) {
  const [addOpen, setAddOpen] = useState(false);
  const [linkingKey, setLinkingKey] = useState<string | null>(null);

  const taggedIds = new Set(value.map((a) => a.personId).filter((x): x is string => Boolean(x)));

  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= value.length) return;
    const next = [...value];
    [next[i], next[j]] = [next[j]!, next[i]!];
    onChange(next);
  };

  const addMember = (m: MemberHit) => {
    if (taggedIds.has(m.id)) return;
    onChange([...value, newAuthor({ personId: m.id, name: m.fullName })]);
  };

  const addExternal = (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    onChange([...value, newAuthor({ name: clean })]);
  };

  const linkRowToMember = (rowKey: string, m: MemberHit) => {
    if (taggedIds.has(m.id)) return;
    onChange(
      value.map((row) => (row.key === rowKey ? { ...row, personId: m.id, name: m.fullName } : row)),
    );
  };

  const unlinkRow = (rowKey: string) => {
    onChange(value.map((row) => (row.key === rowKey ? { ...row, personId: null } : row)));
  };

  return (
    <div className="flex flex-col gap-3">
      {value.length > 0 ? (
        <ol className="flex flex-col divide-y rounded-lg border">
          {value.map((a, i) => (
            <li
              key={a.key}
              className="flex flex-wrap items-center gap-x-2 gap-y-1.5 px-3 py-2 text-sm sm:flex-nowrap"
            >
              <span className="num text-muted-foreground w-5 shrink-0 text-xs">{i + 1}</span>
              <span className="flex min-w-0 flex-1 items-center gap-1.5">
                <span className="truncate font-medium">{a.name}</span>
                <span
                  className={cn(
                    "shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide",
                    a.personId ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground",
                  )}
                >
                  {a.personId ? "MRSL Tagged" : "External"}
                </span>
              </span>

              <div className="ml-auto flex shrink-0 flex-wrap items-center gap-1.5 sm:ml-0">
                {a.personId ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-muted-foreground h-7 px-2 text-xs"
                    disabled={disabled}
                    onClick={() => unlinkRow(a.key)}
                    title="Convert to plain external author"
                  >
                    <Unlink2 className="size-3.5" />
                    <span className="hidden md:inline">Unlink</span>
                  </Button>
                ) : (
                  <MemberSearchPopover
                    open={linkingKey === a.key}
                    onOpenChange={(o) => setLinkingKey(o ? a.key : null)}
                    initialQuery={a.name}
                    excludePersonIds={taggedIds}
                    onPickMember={(m) => linkRowToMember(a.key, m)}
                    trigger={
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        disabled={disabled}
                      >
                        <Link2 className="size-3.5" /> Tag member
                      </Button>
                    }
                  />
                )}

                <label className="text-muted-foreground flex items-center gap-1.5 px-1 text-xs">
                  <Checkbox
                    checked={a.corresponding}
                    disabled={disabled}
                    onCheckedChange={(v) =>
                      onChange(
                        value.map((x) =>
                          x.key === a.key ? { ...x, corresponding: v === true } : x,
                        ),
                      )
                    }
                  />
                  Corresponding
                </label>

                <div className="flex items-center">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    onClick={() => move(i, -1)}
                    disabled={disabled || i === 0}
                    aria-label="Move up"
                  >
                    <ArrowUp className="size-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    onClick={() => move(i, 1)}
                    disabled={disabled || i === value.length - 1}
                    aria-label="Move down"
                  >
                    <ArrowDown className="size-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    onClick={() => onChange(value.filter((x) => x.key !== a.key))}
                    disabled={disabled}
                    aria-label="Remove"
                  >
                    <X className="size-3.5" />
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-muted-foreground rounded-lg border border-dashed p-3 text-sm">
          No authors yet. Search MRSL members below or auto-fill from a DOI above.
        </p>
      )}

      <MemberSearchPopover
        open={addOpen}
        onOpenChange={setAddOpen}
        excludePersonIds={taggedIds}
        allowExternal
        onPickMember={addMember}
        onAddExternal={addExternal}
        trigger={
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={addOpen}
            disabled={disabled || value.length >= 30}
            className="text-muted-foreground w-full justify-start gap-2 font-normal"
          >
            <Search className="size-4 shrink-0 opacity-70" />
            <span className="truncate">
              Search MRSL member to tag, or type an external co-author name…
            </span>
            <UserPlus className="ml-auto size-4 shrink-0 opacity-60" />
          </Button>
        }
      />
    </div>
  );
}
