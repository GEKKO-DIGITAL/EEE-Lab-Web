"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, Search, X } from "lucide-react";

import type { SearchDocType } from "@eee/search";

import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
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

type SearchHit = NonNullable<ReturnType<typeof useSearch>["data"]>[number];

const NONE_SELECTED = "__none__";

function SearchSuggestions({
  listDomId,
  hasQuery,
  isFetching,
  hitCount,
  groups,
  debounced,
  activeKey,
  onActiveKeyChange,
  onSelectHref,
}: {
  listDomId: string;
  hasQuery: boolean;
  isFetching: boolean;
  hitCount: number;
  groups: Array<[SearchDocType, SearchHit[]]>;
  debounced: string;
  activeKey: string | null;
  onActiveKeyChange: (key: string | null) => void;
  onSelectHref: (href: string) => void;
}) {
  return (
    <Command
      shouldFilter={false}
      value={activeKey ?? NONE_SELECTED}
      onValueChange={(v) => onActiveKeyChange(v === NONE_SELECTED ? null : v)}
      className="[&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group]:not([hidden])_~[cmdk-group]]:pt-0 [&_[cmdk-group]]:px-2"
    >
      <CommandList
        id={listDomId}
        aria-busy={isFetching || undefined}
        className="max-h-[min(60vh,22rem)]"
      >
        {hasQuery && isFetching && groups.length === 0 ? (
          <div className="text-muted-foreground flex items-center justify-center gap-2 py-6 text-sm">
            <Loader2 className="size-4 animate-spin" />
            <span>Searching…</span>
          </div>
        ) : null}
        {hasQuery && !isFetching && hitCount === 0 ? (
          <CommandEmpty>Nothing found. Try a different spelling.</CommandEmpty>
        ) : null}
        {!hasQuery ? (
          <CommandGroup heading="Browse">
            {QUICK_LINKS.map((l) => (
              <CommandItem key={l.href} value={l.href} onSelect={() => onSelectHref(l.href)}>
                <SearchHitIcon type={l.type} className="text-muted-foreground size-4" />
                <span>{l.label}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        ) : null}
        {groups.map(([type, hits], i) => (
          <div key={type} className={cn(isFetching && "opacity-60 transition-opacity")}>
            {i > 0 ? <CommandSeparator /> : null}
            <CommandGroup heading={SEARCH_TYPE_LABEL[type]}>
              {hits.map((h) => (
                <CommandItem key={h.id} value={h.id} onSelect={() => onSelectHref(h.href)}>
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
                onSelect={() => onSelectHref(`/search?q=${encodeURIComponent(debounced.trim())}`)}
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
    </Command>
  );
}

/** Inline header search: type in the navbar field; suggestions open underneath. */
export function CommandPalette({ className }: { className?: string }) {
  const router = useRouter();
  const listId = useId();
  const desktopAnchorRef = useRef<HTMLDivElement>(null);
  const desktopInputRef = useRef<HTMLInputElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [q, setQ] = useState("");
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const debounced = useDebounced(q, 150);
  const { data, isFetching } = useSearch(debounced, null, 12);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        const desktop = window.matchMedia("(min-width: 1280px)").matches;
        if (desktop) {
          setOpen(true);
          desktopInputRef.current?.focus();
          desktopInputRef.current?.select();
        } else {
          setMobileOpen(true);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const id = window.requestAnimationFrame(() => mobileInputRef.current?.focus());
    return () => window.cancelAnimationFrame(id);
  }, [mobileOpen]);

  const go = useCallback(
    (href: string) => {
      setOpen(false);
      setMobileOpen(false);
      setQ("");
      setActiveKey(null);
      router.push(href);
    },
    [router],
  );

  const groups = useMemo(() => {
    const map = new Map<SearchDocType, SearchHit[]>();
    for (const h of data ?? []) map.set(h.type, [...(map.get(h.type) ?? []), h]);
    return [...map.entries()];
  }, [data]);

  const hasQuery = debounced.trim().length >= 2;

  const selectableItems = useMemo(() => {
    if (!hasQuery) {
      return QUICK_LINKS.map((l) => ({ key: l.href, href: l.href }));
    }
    const items: Array<{ key: string; href: string }> = [];
    for (const [, hits] of groups) {
      for (const h of hits) items.push({ key: h.id, href: h.href });
    }
    items.push({ key: "__all", href: `/search?q=${encodeURIComponent(debounced.trim())}` });
    return items;
  }, [hasQuery, groups, debounced]);

  useEffect(() => {
    setActiveKey(null);
  }, [debounced, open, mobileOpen]);

  function onSubmitSearch() {
    if (activeKey) {
      const matched = selectableItems.find((item) => item.key === activeKey);
      if (matched) {
        go(matched.href);
        return;
      }
    }
    const term = q.trim();
    if (term.length >= 2) go(`/search?q=${encodeURIComponent(term)}`);
  }

  function handleNavKeyDown(e: React.KeyboardEvent<HTMLInputElement>, isDesktop: boolean) {
    if (e.key === "Escape" && isDesktop) {
      setOpen(false);
      desktopInputRef.current?.blur();
      return;
    }
    if (e.key === "ArrowDown") {
      if (selectableItems.length === 0) return;
      e.preventDefault();
      if (isDesktop && !open) setOpen(true);
      const idx = activeKey ? selectableItems.findIndex((item) => item.key === activeKey) : -1;
      const next = selectableItems[(idx + 1) % selectableItems.length];
      if (next) setActiveKey(next.key);
      return;
    }
    if (e.key === "ArrowUp") {
      if (selectableItems.length === 0) return;
      e.preventDefault();
      if (isDesktop && !open) setOpen(true);
      const idx = activeKey ? selectableItems.findIndex((item) => item.key === activeKey) : -1;
      const next = selectableItems[idx <= 0 ? selectableItems.length - 1 : idx - 1];
      if (next) setActiveKey(next.key);
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      onSubmitSearch();
    }
  }

  return (
    <div className={cn("inline-flex items-center", className)}>
      {/* Mobile: icon opens a compact suggestions panel with its own field */}
      <Popover
        open={mobileOpen}
        onOpenChange={(next) => {
          setMobileOpen(next);
          if (!next) {
            setQ("");
            setActiveKey(null);
          }
        }}
      >
        <PopoverAnchor asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="xl:hidden"
            aria-label="Search"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen(true)}
          >
            <Search className="size-[18px]" />
          </Button>
        </PopoverAnchor>
        <PopoverContent
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="w-[min(calc(100vw-1.5rem),22rem)] p-0 shadow-lg xl:hidden"
        >
          <div className="relative border-b px-3 py-2">
            <Search className="text-muted-foreground pointer-events-none absolute left-5 top-1/2 size-4 -translate-y-1/2" />
            <Input
              ref={mobileInputRef}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => handleNavKeyDown(e, false)}
              placeholder="Search people, papers…"
              className="h-9 border-0 bg-transparent pl-8 pr-8 shadow-none focus-visible:ring-0"
              aria-autocomplete="list"
              aria-controls={`${listId}-mobile`}
            />
            {q ? (
              <button
                type="button"
                onClick={() => {
                  setQ("");
                  setActiveKey(null);
                  mobileInputRef.current?.focus();
                }}
                className="text-muted-foreground hover:bg-accent hover:text-foreground absolute right-4 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded-full"
                aria-label="Clear search"
              >
                <X className="size-3.5" />
              </button>
            ) : null}
          </div>
          <SearchSuggestions
            listDomId={`${listId}-mobile`}
            hasQuery={hasQuery}
            isFetching={isFetching}
            hitCount={data?.length ?? 0}
            groups={groups}
            debounced={debounced}
            activeKey={activeKey}
            onActiveKeyChange={setActiveKey}
            onSelectHref={go}
          />
        </PopoverContent>
      </Popover>

      {/* Desktop: type directly in the navbar; suggestions drop under the field */}
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next && document.activeElement !== desktopInputRef.current) {
            setQ("");
            setActiveKey(null);
          }
        }}
      >
        <PopoverAnchor asChild>
          <div ref={desktopAnchorRef} className="relative hidden xl:block">
            <Search className="text-muted-foreground pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2" />
            <Input
              ref={desktopInputRef}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setOpen(true);
              }}
              onFocus={() => setOpen(true)}
              onKeyDown={(e) => handleNavKeyDown(e, true)}
              placeholder="Search people, papers…"
              className="h-9 w-72 pl-9 pr-14 text-[13px] xl:w-80"
              title="Search (Ctrl+K)"
              aria-expanded={open}
              aria-controls={`${listId}-desktop`}
              aria-autocomplete="list"
              role="combobox"
            />
            {q ? (
              <button
                type="button"
                onClick={() => {
                  setQ("");
                  setActiveKey(null);
                  setOpen(true);
                  desktopInputRef.current?.focus();
                }}
                className="text-muted-foreground hover:bg-accent hover:text-foreground absolute right-9 top-1/2 flex size-5 -translate-y-1/2 items-center justify-center rounded-full"
                aria-label="Clear search"
              >
                <X className="size-3.5" />
              </button>
            ) : (
              <kbd
                aria-hidden="true"
                className="num text-muted-foreground pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border px-1.5 py-0.5 text-[10px] font-medium"
              >
                ⌘K
              </kbd>
            )}
          </div>
        </PopoverAnchor>
        <PopoverContent
          align="end"
          side="bottom"
          sideOffset={8}
          collisionPadding={12}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onInteractOutside={(e) => {
            const t = e.target as HTMLElement | null;
            if (t && desktopAnchorRef.current?.contains(t)) e.preventDefault();
          }}
          className="hidden w-80 p-0 shadow-lg xl:block xl:w-[22rem]"
        >
          <SearchSuggestions
            listDomId={`${listId}-desktop`}
            hasQuery={hasQuery}
            isFetching={isFetching}
            hitCount={data?.length ?? 0}
            groups={groups}
            debounced={debounced}
            activeKey={activeKey}
            onActiveKeyChange={setActiveKey}
            onSelectHref={go}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}
