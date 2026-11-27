"use client";

import { FilterChips } from "@/components/shared/filter-chips";

const PUBLISH = [
  { value: "draft", label: "Drafts" },
  { value: "review", label: "In review" },
  { value: "published", label: "Published" },
  { value: "archived", label: "Archived" },
];

/** Status filter row for publishable content tables. "" = all. */
export function PublishStatusChips({
  value,
  onChange,
  options = PUBLISH,
}: {
  value: string;
  onChange: (v: string) => void;
  options?: { value: string; label: string }[];
}) {
  return (
    <FilterChips
      value={value}
      onChange={onChange}
      options={options}
      allLabel="All"
      ariaLabel="Status"
    />
  );
}
