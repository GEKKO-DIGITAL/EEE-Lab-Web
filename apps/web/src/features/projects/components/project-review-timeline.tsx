import { CheckCircle2, CircleDashed, MessageSquare, XCircle } from "lucide-react";

import { formatDateLong } from "@/lib/format";

type Note = {
  id: string;
  byName: string;
  at: string;
  text: string;
  decision: "approve" | "changes" | "reject" | "comment";
};

const ICON = {
  approve: { Icon: CheckCircle2, cls: "text-success", label: "Approved" },
  changes: { Icon: CircleDashed, cls: "text-warning", label: "Changes requested" },
  reject: { Icon: XCircle, cls: "text-destructive", label: "Not accepted" },
  comment: { Icon: MessageSquare, cls: "text-muted-foreground", label: "Comment" },
} as const;

export function ProjectReviewTimeline({ notes }: { notes: Note[] }) {
  if (notes.length === 0)
    return <p className="text-muted-foreground text-sm">No review notes yet.</p>;
  return (
    <ol className="flex flex-col gap-4">
      {notes.map((n) => {
        const { Icon, cls, label } = ICON[n.decision];
        return (
          <li key={n.id} className="flex gap-3">
            <Icon className={`mt-0.5 size-4 shrink-0 ${cls}`} />
            <div className="flex min-w-0 flex-col gap-1">
              <p className="text-muted-foreground text-xs">
                <span className="text-foreground font-medium">{n.byName}</span> · {label} ·{" "}
                <span className="num">{formatDateLong(n.at)}</span>
              </p>
              <p className="whitespace-pre-line text-sm">{n.text}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
