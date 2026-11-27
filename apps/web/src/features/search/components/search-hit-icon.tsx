import {
  Award,
  BookOpen,
  Briefcase,
  Calendar,
  FlaskConical,
  Newspaper,
  Radio,
  UserRound,
  type LucideIcon,
} from "lucide-react";

import type { SearchDocType } from "@eee/search";

export const SEARCH_TYPE_ICON: Record<SearchDocType, LucideIcon> = {
  person: UserRound,
  paper: BookOpen,
  event: Calendar,
  news: Newspaper,
  project: FlaskConical,
  research: Radio,
  opportunity: Briefcase,
  achievement: Award,
};

export function SearchHitIcon({ type, className }: { type: SearchDocType; className?: string }) {
  const Cmp = SEARCH_TYPE_ICON[type];
  return <Cmp className={className} aria-hidden="true" />;
}
