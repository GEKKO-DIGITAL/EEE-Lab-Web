import Link from "next/link";
import { Award, Coins, Medal, Sparkles, Trophy } from "lucide-react";

import { ACHIEVEMENT_KIND_LABEL, type AchievementPublic } from "@eee/schemas";

import { Badge } from "@/components/ui/badge";
import { formatCurrencyBDT } from "@/lib/format";

const KIND_ICON = {
  award: Award,
  grant: Coins,
  competition: Trophy,
  scholarship: Medal,
  recognition: Sparkles,
} as const;

export function AchievementItem({ item }: { item: AchievementPublic }) {
  const IconCmp = KIND_ICON[item.kind];
  return (
    <li
      id={item.id}
      className="grid grid-cols-[40px_minmax(0,1fr)] gap-4 border-b py-5 last:border-b-0 sm:grid-cols-[72px_40px_minmax(0,1fr)]"
    >
      <span className="num text-muted-foreground hidden pt-1 text-sm sm:block">{item.year}</span>
      <span className="bg-copper/12 text-copper flex size-10 items-center justify-center rounded-lg">
        <IconCmp className="size-5" />
      </span>
      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-balance text-[15px] font-semibold leading-snug">{item.title}</span>
          <Badge
            variant="outline"
            className="num h-5 rounded px-1.5 text-[10px] uppercase tracking-wider"
          >
            {ACHIEVEMENT_KIND_LABEL[item.kind]}
          </Badge>
          <span className="num text-muted-foreground text-xs sm:hidden">{item.year}</span>
        </div>
        <span className="text-muted-foreground text-sm">
          {item.awardedBy ? <>{item.awardedBy}</> : null}
          {item.amount ? <span className="num"> · {formatCurrencyBDT(item.amount)}</span> : null}
        </span>
        {item.recipients.length ? (
          <span className="flex flex-wrap gap-x-2 text-sm">
            {item.recipients.map((r, i) => (
              <span key={r.personId}>
                {r.slug ? (
                  <Link
                    href={`/people/${r.slug}`}
                    className="text-primary font-medium hover:underline"
                  >
                    {r.name}
                  </Link>
                ) : (
                  <span className="font-medium">{r.name}</span>
                )}
                {i < item.recipients.length - 1 ? "," : ""}
              </span>
            ))}
          </span>
        ) : null}
        {item.description ? (
          <p className="text-muted-foreground text-pretty text-sm">{item.description}</p>
        ) : null}
      </div>
    </li>
  );
}
