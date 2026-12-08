"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Search, X } from "lucide-react";

import type { SearchDocType } from "@eee/search";

import { Button } from "@/components/ui/button";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { SEARCH_TYPE_LABEL } from "@/features/search/params";
import { useDebounced } from "@/hooks/use-debounced";
import { cn } from "@/lib/utils";

import { SearchHitIcon } from "./search-hit-icon";
import { useSearch } from "../use-search";

const QUICK_LINKS: { label: string; href: string; type: SearchDocType }[] = [
  { label: "Supervisors", href: "/people/teachers", type: "person" },
  { label: "Publications", href: "/papers", type: "paper" },
  { label: "News & notices", href: "/news", type: "news" },
  { label: "Research areas", href: "/research", type: "research" },
];

/** Header search button + ⌘K palette. Results come from `/api/search`. */
export function CommandPalette({ className }: { className?: string }) {
  const router = useRouter();
  const inputWrapRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const debounced = useDebounced(q, 150);
  const { data, isFetching } = useSearch(debounced, null, 12);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const go = useCallback(
    (href: string) => {
      setOpen(false);
      setQ("");
      router.push(href);
    },
    [router],
  );

  const groups = useMemo(() => {
    const map = new Map<SearchDocType, NonNullable<typeof data>>();
    for (const h of data ?? []) map.set(h.type, [...(map.get(h.type) ?? []), h]);
    return [...map.entries()];
  }, [data]);

  const hasQuery = debounced.trim().length >= 2;

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className={cn("lg:hidden", className)}
        aria-label="Search"
        onClick={() => setOpen(true)}
      >
        <Search className="size-[18px]" />
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        className={cn(
          "text-muted-foreground hidden h-9 w-56 justify-start gap-2 lg:inline-flex",
          className,
        )}
        title="Search (Ctrl+K)"
      >
        <Search className="size-4" />
        <span className="flex-1 text-left text-[13px]">Search people, papers…</span>
        <kbd
          aria-hidden="true"
          className="num bg-muted rounded border px-1.5 py-0.5 text-[10px] font-medium"
        >
          ⌘K
        </kbd>
      </Button>
      <CommandDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setQ("");
        }}
        title="Search"
        description="Search people, papers, events and more"
        shouldFilter={false}
        className="top-[15%] translate-y-0 sm:max-w-xl"
      >
        <div ref={inputWrapRef} className="relative">
          <CommandInput
            placeholder="Type a name, student ID, paper title…"
            value={q}
            onValueChange={setQ}
            className="pr-16"
          />
          {q ? (
            <button
              type="button"
              onClick={() => {
                setQ("");
                inputWrapRef.current
                  ?.querySelector<HTMLInputElement>('[data-slot="command-input"]')
                  ?.focus();
              }}
              className="text-muted-foreground hover:bg-accent hover:text-foreground absolute right-10 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded-full"
              aria-label="Clear search"
            >
              <X className="size-3.5" />
            </button>
          ) : null}
        </div>
        <CommandList className="max-h-[60vh]">
          {hasQuery && !isFetching && (data?.length ?? 0) === 0 ? (
            <CommandEmpty>Nothing found. Try a different spelling.</CommandEmpty>
          ) : null}
          {!hasQuery ? (
            <CommandGroup heading="Browse">
              {QUICK_LINKS.map((l) => (
                <CommandItem key={l.href} value={l.href} onSelect={() => go(l.href)}>
                  <SearchHitIcon type={l.type} className="text-muted-foreground size-4" />
                  <span>{l.label}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          {groups.map(([type, hits], i) => (
            <div key={type}>
              {i > 0 ? <CommandSeparator /> : null}
              <CommandGroup heading={SEARCH_TYPE_LABEL[type]}>
                {hits.map((h) => (
                  <CommandItem key={h.id} value={h.id} onSelect={() => go(h.href)}>
                    <SearchHitIcon type={h.type} className="text-muted-foreground size-4" />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate">{h.title}</span>
                      {h.subtitle ? (
                        <span className="text-muted-foreground truncate text-xs">{h.subtitle}</span>
                      ) : null}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </div>
          ))}
          {hasQuery ? (
            <>
              <CommandSeparator />
              <CommandGroup>
                <CommandItem
                  value="__all"
                  onSelect={() => go(`/search?q=${encodeURIComponent(debounced.trim())}`)}
                >
                  <ArrowRight className="text-muted-foreground size-4" />
                  <span>
                    See all results for <span className="font-medium">“{debounced.trim()}”</span>
                  </span>
                </CommandItem>
              </CommandGroup>
            </>
          ) : null}
        </CommandList>
      </CommandDialog>
    </>
  );
}
