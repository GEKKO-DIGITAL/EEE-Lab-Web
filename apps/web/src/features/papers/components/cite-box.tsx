"use client";

import { useState } from "react";
import { Check, Copy, Quote } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type CitePaper = {
  id: string;
  title: string;
  year: number;
  venue: string | null;
  doi: string | null;
  type: string;
  authorNames: string[];
};

type Style = "apa" | "ieee" | "bibtex";
const LABEL: Record<Style, string> = { apa: "APA", ieee: "IEEE", bibtex: "BibTeX" };

/** "Md. Zahid Hasan" → { last: "Hasan", initials: "M. Z." } */
function split(name: string) {
  const parts = name
    .replace(/^(Dr|Prof|Engr)\.?\s+/i, "")
    .trim()
    .split(/\s+/);
  const last = parts.pop() ?? name;
  const initials = parts
    .map((p) => p.replace(/\.$/, ""))
    .filter(Boolean)
    .map((p) => `${p[0]!.toUpperCase()}.`)
    .join(" ");
  return { last, initials };
}

function apa(p: CitePaper) {
  const names = p.authorNames.map((n) => {
    const { last, initials } = split(n);
    return initials ? `${last}, ${initials}` : last;
  });
  const authors =
    names.length <= 1
      ? (names[0] ?? "")
      : `${names.slice(0, -1).join(", ")}, & ${names[names.length - 1]}`;
  return [
    `${authors} (${p.year}). ${p.title}.`,
    p.venue ? ` ${p.venue}.` : "",
    p.doi ? ` https://doi.org/${p.doi}` : "",
  ].join("");
}

function ieee(p: CitePaper) {
  const names = p.authorNames.map((n) => {
    const { last, initials } = split(n);
    return initials ? `${initials} ${last}` : last;
  });
  const authors =
    names.length <= 2
      ? names.join(" and ")
      : `${names.slice(0, -1).join(", ")}, and ${names.at(-1)}`;
  return [
    `${authors}, "${p.title},"`,
    p.venue ? ` ${p.venue},` : "",
    ` ${p.year}.`,
    p.doi ? ` doi: ${p.doi}.` : "",
  ].join("");
}

function bibtex(p: CitePaper) {
  const first = p.authorNames[0] ? split(p.authorNames[0]).last : "mrsl";
  const word = p.title.split(/\s+/).find((w) => w.length > 3) ?? "paper";
  const key = `${first}${p.year}${word}`.toLowerCase().replace(/[^a-z0-9]/g, "");
  const kind =
    p.type === "conference" ? "inproceedings" : p.type === "thesis" ? "mastersthesis" : "article";
  const venueField = p.type === "conference" ? "booktitle" : "journal";
  const fields = [
    ["title", `{${p.title}}`],
    ["author", `{${p.authorNames.join(" and ")}}`],
    p.venue ? [venueField, `{${p.venue}}`] : null,
    ["year", `{${p.year}}`],
    p.doi ? ["doi", `{${p.doi}}`] : null,
  ].filter(Boolean) as Array<[string, string]>;
  return `@${kind}{${key},\n${fields.map(([k, v]) => `  ${k} = ${v}`).join(",\n")}\n}`;
}

const FORMAT: Record<Style, (p: CitePaper) => string> = { apa, ieee, bibtex };

/** Citation in APA, IEEE or BibTeX, with one-click copy. */
export function CiteBox({ paper }: { paper: CitePaper }) {
  const [style, setStyle] = useState<Style>("apa");
  const [copied, setCopied] = useState(false);
  const text = FORMAT[style](paper);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="bg-surface flex flex-col gap-3 rounded-xl border p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-muted-foreground flex items-center gap-2 text-sm font-semibold uppercase tracking-wide">
          <Quote className="size-4" /> Cite
        </h2>
        <div className="flex items-center gap-2">
          <div
            role="tablist"
            aria-label="Citation style"
            className="bg-card flex rounded-md border p-0.5"
          >
            {(Object.keys(LABEL) as Style[]).map((s) => (
              <button
                key={s}
                type="button"
                role="tab"
                aria-selected={style === s}
                onClick={() => setStyle(s)}
                className={cn(
                  "rounded px-2.5 py-1 text-xs font-medium transition-colors",
                  style === s
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {LABEL[s]}
              </button>
            ))}
          </div>
          <Button type="button" variant="outline" size="sm" onClick={copy} className="press">
            {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
            {copied ? "Copied" : "Copy"}
          </Button>
        </div>
      </div>
      <pre
        className={cn(
          "num text-muted-foreground select-all whitespace-pre-wrap break-words text-sm leading-relaxed",
          style === "bibtex" && "font-mono text-[12.5px]",
        )}
      >
        {text}
      </pre>
    </section>
  );
}
