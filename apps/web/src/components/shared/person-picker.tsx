"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronsUpDown, X } from "lucide-react";

import type { Page, PersonPublic, PersonType } from "@eee/schemas";

import { personSubtitle } from "@/components/cards/person-card";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useDebounced } from "@/hooks/use-debounced";
import type { ActionResult } from "@/lib/errors/action-result";
import { cn } from "@/lib/utils";

export type PickedPerson = { id: string; name: string; sub?: string | null };

async function searchPeople(type: PersonType, q: string): Promise<PickedPerson[]> {
  const sp = new URLSearchParams({ type, limit: "8" });
  if (q.trim()) sp.set("q", q.trim());
  const res = await fetch(`/api/people?${sp}`, { credentials: "same-origin" });
  const json = (await res.json()) as ActionResult<Page<PersonPublic>>;
  if (!json.ok) return [];
  return json.data.items.map((p) => ({ id: p.id, name: p.fullName, sub: personSubtitle(p) }));
}

/**
 * Searchable person selector (single or multi). Searches the directory by name
 * or student ID via `/api/people`; shows chips for selections.
 */
export function PersonPicker({
  type,
  value,
  onChange,
  multiple = false,
  max = 6,
  lockedIds = [],
  placeholder = "Search by name or student ID",
  disabled,
  className,
}: {
  type: PersonType;
  value: PickedPerson[];
  onChange: (next: PickedPerson[]) => void;
  multiple?: boolean;
  max?: number;
  /** Selections that cannot be removed (e.g. yourself). */
  lockedIds?: string[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const debounced = useDebounced(q, 200);
  const { data, isFetching } = useQuery({
    queryKey: ["people", "pick", type, debounced],
    queryFn: () => searchPeople(type, debounced),
    enabled: open,
    staleTime: 60_000,
  });
  const selected = new Set(value.map((v) => v.id));
  const full = multiple && value.length >= max;

  function toggle(p: PickedPerson) {
    if (selected.has(p.id)) {
      if (lockedIds.includes(p.id)) return;
      onChange(value.filter((v) => v.id !== p.id));
      return;
    }
    if (!multiple) {
      onChange([p]);
      setOpen(false);
      return;
    }
    if (full) return;
    onChange([...value, p]);
  }

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {value.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5">
          {value.map((p) => {
            const locked = lockedIds.includes(p.id);
            return (
              <li
                key={p.id}
                className="bg-card inline-flex items-center gap-1 rounded-full border py-1 pl-2.5 pr-1 text-sm"
              >
                <span className="font-medium">{p.name}</span>
                {p.sub ? <span className="text-muted-foreground text-xs">· {p.sub}</span> : null}
                {locked ? (
                  <span className="num bg-muted text-muted-foreground ml-1 rounded-full px-1.5 py-0.5 text-[10px] uppercase">
                    you
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onChange(value.filter((v) => v.id !== p.id))}
                    className="text-muted-foreground hover:bg-accent hover:text-foreground ml-0.5 flex size-5 items-center justify-center rounded-full"
                    aria-label={`Remove ${p.name}`}
                    disabled={disabled}
                  >
                    <X className="size-3" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
      <Popover modal open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            disabled={disabled || full}
            className="text-muted-foreground w-full justify-between font-normal"
            data-no-row
          >
            {full
              ? `Maximum ${max} selected`
              : multiple || value.length === 0
                ? placeholder
                : value[0]!.name}
            <ChevronsUpDown className="size-4 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
          <Command shouldFilter={false}>
            <CommandInput placeholder={placeholder} value={q} onValueChange={setQ} />
            <CommandList>
              {!isFetching && (data?.length ?? 0) === 0 ? (
                <CommandEmpty>No one found.</CommandEmpty>
              ) : null}
              <CommandGroup>
                {(data ?? []).map((p) => (
                  <CommandItem key={p.id} value={p.id} onSelect={() => toggle(p)}>
                    <Check
                      className={cn("size-4", selected.has(p.id) ? "opacity-100" : "opacity-0")}
                    />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate">{p.name}</span>
                      {p.sub ? (
                        <span className="text-muted-foreground truncate text-xs">{p.sub}</span>
                      ) : null}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}
