import { cn } from "@/lib/utils";

type Block =
  | { kind: "h"; level: 2 | 3 | 4; text: string }
  | { kind: "ul"; items: string[] }
  | { kind: "ol"; items: string[] }
  | { kind: "p"; text: string };

/** Minimal, HTML-free parser for the light markdown editors type: headings, bullet/numbered lists, paragraphs. */
function parse(src: string): Block[] {
  const blocks: Block[] = [];
  for (const raw of src.replace(/\r\n/g, "\n").split(/\n{2,}/)) {
    const chunk = raw.trim();
    if (!chunk) continue;
    const lines = chunk.split("\n").map((l) => l.trim());
    const heading = /^(#{1,4})\s+(.+)$/.exec(lines[0]!);
    if (heading && lines.length === 1) {
      const level = Math.min(4, Math.max(2, heading[1]!.length)) as 2 | 3 | 4;
      blocks.push({ kind: "h", level, text: heading[2]! });
      continue;
    }
    if (lines.every((l) => /^[-*•]\s+/.test(l))) {
      blocks.push({ kind: "ul", items: lines.map((l) => l.replace(/^[-*•]\s+/, "")) });
      continue;
    }
    if (lines.every((l) => /^\d+[.)]\s+/.test(l))) {
      blocks.push({ kind: "ol", items: lines.map((l) => l.replace(/^\d+[.)]\s+/, "")) });
      continue;
    }
    // A heading followed directly by text on the next line.
    if (heading) {
      const level = Math.min(4, Math.max(2, heading[1]!.length)) as 2 | 3 | 4;
      blocks.push({ kind: "h", level, text: heading[2]! });
      blocks.push({ kind: "p", text: lines.slice(1).join(" ") });
      continue;
    }
    blocks.push({ kind: "p", text: lines.join(" ") });
  }
  return blocks;
}

/** Inline emphasis only: **bold** and *italic*. Everything else is literal text (never HTML). */
function inline(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).filter(Boolean);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**"))
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2)
      return <em key={i}>{part.slice(1, -1)}</em>;
    return <span key={i}>{part}</span>;
  });
}

export function RichText({ text, className }: { text: string; className?: string }) {
  const blocks = parse(text);
  return (
    <div className={cn("space-y-4 text-pretty", className)}>
      {blocks.map((b, i) => {
        switch (b.kind) {
          case "h": {
            const Tag = `h${b.level}` as const;
            return (
              <Tag
                key={i}
                className={cn(
                  "font-semibold tracking-tight",
                  b.level === 2 ? "pt-2 text-xl" : b.level === 3 ? "pt-1 text-lg" : "text-base",
                )}
              >
                {inline(b.text)}
              </Tag>
            );
          }
          case "ul":
            return (
              <ul key={i} className="marker:text-muted-foreground list-disc space-y-1.5 pl-5">
                {b.items.map((it, j) => (
                  <li key={j}>{inline(it)}</li>
                ))}
              </ul>
            );
          case "ol":
            return (
              <ol
                key={i}
                className="num marker:text-muted-foreground list-decimal space-y-1.5 pl-5"
              >
                {b.items.map((it, j) => (
                  <li key={j}>{inline(it)}</li>
                ))}
              </ol>
            );
          default:
            return <p key={i}>{inline(b.text)}</p>;
        }
      })}
    </div>
  );
}
