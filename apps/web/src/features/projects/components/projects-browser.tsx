"use client";

import { useMemo } from "react";
import Link from "next/link";
import { FlaskConical } from "lucide-react";
import { parseAsInteger, parseAsString, useQueryStates } from "nuqs";

import { projectType, type Page, type ProjectPublic, type ResearchAreaPublic } from "@eee/schemas";

import type { ColumnDef } from "@/components/admin/data-table";
import { ProjectCard } from "@/components/cards/project-card";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterChips } from "@/components/shared/filter-chips";
import { PagedList } from "@/components/shared/paged-list";
import { CardGridSkeleton } from "@/components/shared/skeletons";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { joinNames } from "@/lib/format";
import { keys } from "@/lib/query/keys";

const TYPE_LABEL: Record<ProjectPublic["type"], string> = {
  project: "Projects",
  thesis: "Theses",
  capstone: "Capstones",
};

const hrefFor = (p: ProjectPublic) => `/projects/${p.slug}`;

const columns: ColumnDef<ProjectPublic, unknown>[] = [
  {
    id: "title",
    header: "Project",
    cell: ({ row }) => (
      <Link
        href={hrefFor(row.original)}
        className="hover:text-primary block min-w-0 max-w-xl truncate font-medium"
      >
        {row.original.title}
      </Link>
    ),
  },
  {
    id: "type",
    header: "Type",
    cell: ({ row }) => (
      <Badge
        variant="secondary"
        className="num rounded px-1.5 text-[10px] uppercase tracking-wider"
      >
        {row.original.type}
      </Badge>
    ),
  },
  {
    id: "year",
    header: "Year",
    cell: ({ row }) => <span className="num text-muted-foreground">{row.original.year}</span>,
  },
  {
    id: "students",
    header: "Students",
    cell: ({ row }) => (
      <span className="text-muted-foreground block max-w-[16rem] truncate">
        {joinNames(
          row.original.students.map((s) => s.name),
          2,
        )}
      </span>
    ),
    meta: { className: "hidden md:table-cell" },
  },
  {
    id: "supervisor",
    header: "Supervisor",
    cell: ({ row }) => (
      <span className="text-muted-foreground">{row.original.supervisor?.name ?? ""}</span>
    ),
    meta: { className: "hidden lg:table-cell" },
  },
];

export function ProjectsBrowser({
  initialPage,
  areas,
  years,
}: {
  initialPage: Page<ProjectPublic>;
  areas: ResearchAreaPublic[];
  years: number[];
}) {
  const [f, setF] = useQueryStates(
    {
      type: parseAsString.withDefault(""),
      year: parseAsInteger,
      area: parseAsString.withDefault(""),
    },
    { history: "replace", shallow: true },
  );
  const params = useMemo(
    () => ({ type: f.type || null, year: f.year ?? null, area: f.area || null }),
    [f],
  );
  const pristine = !f.type && !f.year && !f.area;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <FilterChips
          ariaLabel="Type"
          value={f.type}
          onChange={(type) => void setF({ type })}
          options={projectType.options.map((t) => ({ value: t, label: TYPE_LABEL[t] }))}
          allLabel="All work"
        />
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] gap-2 sm:flex">
          <Select
            value={f.year ? String(f.year) : "all"}
            onValueChange={(v) => void setF({ year: v === "all" ? null : Number(v) })}
          >
            <SelectTrigger className="w-full sm:w-32" aria-label="Year">
              <SelectValue placeholder="Year" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All years</SelectItem>
              {years.map((y) => (
                <SelectItem key={y} value={String(y)} className="num">
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={f.area || "all"}
            onValueChange={(v) => void setF({ area: v === "all" ? "" : v })}
          >
            <SelectTrigger className="w-full sm:w-56" aria-label="Research area">
              <SelectValue placeholder="Research area" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All research areas</SelectItem>
              {areas.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <PagedList<ProjectPublic>
        queryKey={keys.projects.list(params)}
        path="/api/projects"
        params={params}
        initialPage={initialPage}
        pristine={pristine}
        columns={columns}
        rowHref={hrefFor}
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4"
        renderItem={(p) => <ProjectCard key={p.id} project={p} />}
        skeleton={<CardGridSkeleton count={6} />}
        empty={
          <EmptyState
            icon={FlaskConical}
            title="No projects match"
            description="Try a different year, type or area."
          />
        }
      />
    </div>
  );
}
