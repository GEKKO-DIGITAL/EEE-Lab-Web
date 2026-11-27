#!/usr/bin/env node
/**
 * Scaffold a new content feature as a full vertical slice, wired into every
 * registry the platform needs so it is compatible with RBAC, caching,
 * pagination, the admin CMS and the Firestore indexes from day one.
 *
 *   pnpm scaffold:feature <plural-kebab-name> [--singular=<kebab>] [--dry-run]
 *   pnpm scaffold:feature workshops
 *   pnpm scaffold:feature case-studies --singular=case-study
 *
 * It only ADDS code. Existing files are patched by inserting at well-known
 * anchors; the whole run is validated first and aborted untouched on any
 * conflict. Full-text search, seed fixtures and Cloud Function triggers are
 * deliberately left as follow-ups (see `.cursor/rules/feature-module.mdc`).
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const singularArg = args.find((a) => a.startsWith("--singular="))?.split("=")[1];
const rawName = args.find((a) => !a.startsWith("--"));

function die(msg) {
  console.error(`\nscaffold:feature: ${msg}\n`);
  process.exit(1);
}

if (!rawName || args.includes("--help")) {
  console.log(
    "Usage: pnpm scaffold:feature <plural-kebab-name> [--singular=<kebab>] [--dry-run]\n" +
      "Example: pnpm scaffold:feature workshops",
  );
  process.exit(rawName ? 0 : 1);
}

const KEBAB = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
if (!KEBAB.test(rawName)) die(`"${rawName}" must be lowercase kebab-case, e.g. "case-studies".`);

const singularize = (s) =>
  s.endsWith("ies")
    ? `${s.slice(0, -3)}y`
    : s.endsWith("ses")
      ? s.slice(0, -2)
      : s.replace(/s$/, "");
const kp = rawName;
const ks = singularArg ?? singularize(kp);
if (!KEBAB.test(ks)) die(`singular "${ks}" must be lowercase kebab-case.`);
if (ks === kp) die(`plural and singular are identical ("${kp}"). Pass --singular=<kebab>.`);

const camel = (s) => s.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
const pascal = (s) => camel(s).replace(/^./, (c) => c.toUpperCase());
const words = (s) => s.replace(/-/g, " ");
const cap = (s) => s.replace(/^./, (c) => c.toUpperCase());
const n = {
  kp,
  ks,
  cp: camel(kp),
  cs: camel(ks),
  pp: pascal(kp),
  ps: pascal(ks),
  lp: cap(words(kp)),
  ls: cap(words(ks)),
  lsl: words(ks),
  lpl: words(kp),
};

const RESERVED = new Set([
  "api",
  "portal",
  "people",
  "papers",
  "events",
  "news",
  "projects",
  "research",
  "achievements",
  "gallery",
  "contact",
  "search",
  "sign-in",
  "sign-up",
  "forbidden",
  "accounts",
  "opportunities",
  "settings",
  "inbox",
  "invites",
  "audit",
]);
if (RESERVED.has(kp)) die(`"${kp}" already exists or is reserved.`);

const rel = (p) => path.join(ROOT, ...p.split("/"));
const read = (p) => fs.readFileSync(rel(p), "utf8");

/** path -> final content; written only after every check passes. */
const writes = new Map();
const created = [];
const patched = [];

function create(p, content) {
  if (fs.existsSync(rel(p))) die(`${p} already exists. Pick another name.`);
  writes.set(p, content);
  created.push(p);
}

function patch(p, anchor, insertion, { where = "before", marker }) {
  const eol = "\n";
  const current = writes.get(p) ?? read(p).replace(/\r\n/g, "\n");
  if (marker && current.includes(marker)) die(`${p} already contains ${marker}.`);
  const idx = typeof anchor === "string" ? current.indexOf(anchor) : current.search(anchor);
  if (idx === -1) die(`Could not find the insertion point in ${p}:\n  ${String(anchor)}`);
  const len = typeof anchor === "string" ? anchor.length : current.match(anchor)[0].length;
  const at = where === "before" ? idx : idx + len;
  writes.set(p, current.slice(0, at) + insertion.replace(/\n/g, eol) + current.slice(at));
  if (!patched.includes(p)) patched.push(p);
}

/* ------------------------------------------------------------------ *
 * New files
 * ------------------------------------------------------------------ */

// ---- schema (packages/schemas) ----
create(
  `packages/schemas/src/${kp}.ts`,
  `import { z } from "zod";

import { baseDoc, isoDate, longText, mediumText, publishStatus, slug } from "./common";

/** \`${n.cp}/{id}\` */
export const ${n.cs}Schema = baseDoc.extend({
  slug,
  title: z.string().trim().min(3).max(200),
  summary: mediumText.nullable().default(null),
  /** Markdown body. */
  body: longText.default(""),
  status: publishStatus.default("draft"),
  publishedAt: isoDate.nullable().default(null),
  authorName: z.string().nullable().default(null),
  searchTokens: z.array(z.string()).default([]),
});
export type ${n.ps} = z.infer<typeof ${n.cs}Schema>;

export const ${n.cs}Input = z.object({
  title: z.string().trim().min(3).max(200),
  summary: mediumText.optional().or(z.literal("")),
  body: longText.default(""),
});
export type ${n.ps}Input = z.infer<typeof ${n.cs}Input>;

/** What leaves the server: no tokens, tenant or creator. */
export const ${n.cs}PublicSchema = ${n.cs}Schema.omit({
  searchTokens: true,
  tenantId: true,
  createdBy: true,
});
export type ${n.ps}Public = z.infer<typeof ${n.cs}PublicSchema>;
`,
);

// ---- feature: domain (pure, unit-tested) ----
create(
  `apps/web/src/features/${kp}/${kp}.domain.ts`,
  `import type { ${n.ps}, ${n.ps}Input } from "@eee/schemas";
import { buildTextTokens } from "@eee/search";

import { newId, slugWithSuffix } from "@/lib/ids";

const blank = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null);

/** Pure builder: input + context in, a complete document out. No I/O. */
export function build${n.ps}Doc(
  input: ${n.ps}Input,
  ctx: { now: string; by: string | null; authorName: string | null; existing?: ${n.ps} },
): ${n.ps} {
  return {
    id: ctx.existing?.id ?? newId(),
    tenantId: ctx.existing?.tenantId ?? "eee",
    createdAt: ctx.existing?.createdAt ?? ctx.now,
    updatedAt: ctx.now,
    createdBy: ctx.existing?.createdBy ?? ctx.by,
    slug: ctx.existing?.slug ?? slugWithSuffix(input.title),
    title: input.title.trim(),
    summary: blank(input.summary),
    body: input.body,
    status: ctx.existing?.status ?? "draft",
    publishedAt: ctx.existing?.publishedAt ?? null,
    authorName: ctx.existing?.authorName ?? ctx.authorName,
    searchTokens: buildTextTokens(input.title, [input.summary ?? ""]),
  };
}
`,
);

create(
  `apps/web/src/features/${kp}/${kp}.domain.test.ts`,
  `import { describe, expect, it } from "vitest";

import { ${n.cs}Input } from "@eee/schemas";

import { build${n.ps}Doc } from "./${kp}.domain";

const now = "2026-01-01T00:00:00.000Z";
const ctx = { now, by: "u1", authorName: "A. Author" };

describe("build${n.ps}Doc", () => {
  it("creates a draft with a slug and search tokens", () => {
    const doc = build${n.ps}Doc(${n.cs}Input.parse({ title: "Power Systems Primer" }), ctx);
    expect(doc.status).toBe("draft");
    expect(doc.slug).toMatch(/^power-systems-primer-[a-z0-9]{4}$/);
    expect(doc.searchTokens.length).toBeGreaterThan(0);
    expect(doc.createdBy).toBe("u1");
  });

  it("keeps identity, slug and creation data when editing", () => {
    const first = build${n.ps}Doc(${n.cs}Input.parse({ title: "Original Title" }), ctx);
    const later = "2026-02-01T00:00:00.000Z";
    const next = build${n.ps}Doc(${n.cs}Input.parse({ title: "Renamed Title" }), {
      ...ctx,
      now: later,
      by: "u2",
      existing: first,
    });
    expect(next.id).toBe(first.id);
    expect(next.slug).toBe(first.slug);
    expect(next.createdAt).toBe(first.createdAt);
    expect(next.createdBy).toBe("u1");
    expect(next.updatedAt).toBe(later);
    expect(next.title).toBe("Renamed Title");
  });
});
`,
);

// ---- feature: params / repo / actions ----
create(
  `apps/web/src/features/${kp}/params.ts`,
  `import type { z } from "zod";

import { pageParams } from "@eee/schemas";

export const ${n.cs}ListQuery = pageParams;
export type ${n.ps}ListQuery = z.infer<typeof ${n.cs}ListQuery>;
`,
);

create(
  `apps/web/src/features/${kp}/${kp}.repo.ts`,
  `import "server-only";

import {
  COLLECTIONS,
  type Page,
  type PublishStatus,
  type ${n.ps},
  type ${n.ps}Public,
} from "@eee/schemas";

import { getDb, pageSpec, toPage, type OrderBy, type Where } from "@/lib/db";

const ORDER: OrderBy[] = [["publishedAt", "desc"]];

async function col() {
  const db = await getDb();
  return db.collection<${n.ps}>(COLLECTIONS.${n.cp});
}

export function to${n.ps}Public(x: ${n.ps}): ${n.ps}Public {
  const { searchTokens: _s, tenantId: _t, createdBy: _c, ...rest } = x;
  return rest;
}

export type ${n.ps}ListParams = {
  limit: number;
  cursor?: string | null;
  status?: PublishStatus | "all";
};

export async function list${n.pp}(params: ${n.ps}ListParams): Promise<Page<${n.ps}Public>> {
  const c = await col();
  const where: Where[] = [];
  const status = params.status ?? "published";
  if (status !== "all") where.push(["status", "==", status]);
  const order: OrderBy[] = status === "published" ? ORDER : [["updatedAt", "desc"]];
  const rows = await c.query(pageSpec({ where, orderBy: order }, params.limit, params.cursor));
  const page = toPage(rows, params.limit, order);
  return { ...page, items: page.items.map(to${n.ps}Public) };
}

export async function get${n.ps}BySlug(slug: string): Promise<${n.ps} | null> {
  const rows = await (await col()).query({ where: [["slug", "==", slug]], limit: 1 });
  return rows[0] ?? null;
}
export async function get${n.ps}(id: string): Promise<${n.ps} | null> {
  return (await col()).get(id);
}
export async function save${n.ps}(x: ${n.ps}) {
  await (await col()).set(x.id, x);
}
export async function delete${n.ps}(id: string) {
  await (await col()).delete(id);
}
`,
);

create(
  `apps/web/src/features/${kp}/actions.ts`,
  `"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

import { can } from "@eee/rbac";
import { ${n.cs}Input, publishStatus, type ${n.ps} } from "@eee/schemas";

import { writeAudit } from "@/features/audit/audit.repo";
import { CACHE_TAGS } from "@/features/site/site.repo";
import { requirePermission, requestMeta } from "@/lib/auth/guards";
import { AppError } from "@/lib/errors/app-error";
import { safeAction } from "@/lib/errors/action-result";

import { build${n.ps}Doc } from "./${kp}.domain";
import { delete${n.ps}, get${n.ps}, save${n.ps} } from "./${kp}.repo";

const saveInput = z.object({
  id: z.string().min(1).nullable().optional(),
  status: publishStatus,
  data: ${n.cs}Input,
});

function invalidate(slug: string) {
  revalidateTag(CACHE_TAGS.${n.cp});
  revalidatePath("/${kp}");
  revalidatePath(\`/${kp}/\${slug}\`);
  revalidatePath("/portal/admin/${kp}");
}

export async function save${n.ps}Action(raw: unknown) {
  return safeAction("${ks}.save", async () => {
    const actor = await requirePermission("${kp}:draft");
    const input = saveInput.parse(raw);
    const existing = input.id ? await get${n.ps}(input.id) : null;
    if (input.id && !existing) throw new AppError("not-found", "${n.ls}");
    // Drafters may only touch their own unpublished items; publishing needs the publish permission.
    const isPublisher = can(actor.role, "${kp}:publish");
    if (
      existing &&
      !isPublisher &&
      (existing.createdBy !== actor.uid || existing.status === "published")
    )
      throw new AppError("forbidden");
    if (!isPublisher && input.status !== "draft") throw new AppError("forbidden");

    const now = new Date().toISOString();
    const doc: ${n.ps} = build${n.ps}Doc(input.data, {
      now,
      by: actor.uid,
      authorName: actor.displayName,
      existing: existing ?? undefined,
    });
    doc.status = input.status;
    if (input.status === "published" && (!existing || existing.status !== "published"))
      doc.publishedAt = now;
    await save${n.ps}(doc);
    await writeAudit({
      actor,
      action: input.status === "published" ? "${ks}.publish" : existing ? "${ks}.update" : "${ks}.create",
      targetType: "${ks}",
      targetId: doc.id,
      targetLabel: doc.title,
      ...(await requestMeta()),
    });
    invalidate(doc.slug);
    return { id: doc.id, slug: doc.slug };
  });
}

export async function set${n.ps}StatusAction(raw: unknown) {
  return safeAction("${ks}.setStatus", async () => {
    const actor = await requirePermission("${kp}:publish");
    const { id, status } = z.object({ id: z.string().min(1), status: publishStatus }).parse(raw);
    const item = await get${n.ps}(id);
    if (!item) throw new AppError("not-found", "${n.ls}");
    const now = new Date().toISOString();
    await save${n.ps}({
      ...item,
      status,
      updatedAt: now,
      publishedAt: status === "published" ? (item.publishedAt ?? now) : item.publishedAt,
    });
    await writeAudit({
      actor,
      action: status === "published" ? "${ks}.publish" : status === "archived" ? "${ks}.archive" : "${ks}.unpublish",
      targetType: "${ks}",
      targetId: id,
      targetLabel: item.title,
      ...(await requestMeta()),
    });
    invalidate(item.slug);
  });
}

export async function delete${n.ps}Action(raw: unknown) {
  return safeAction("${ks}.delete", async () => {
    const actor = await requirePermission("${kp}:delete");
    const { id } = z.object({ id: z.string().min(1) }).parse(raw);
    const item = await get${n.ps}(id);
    if (!item) throw new AppError("not-found", "${n.ls}");
    await delete${n.ps}(id);
    await writeAudit({
      actor,
      action: "${ks}.delete",
      targetType: "${ks}",
      targetId: id,
      targetLabel: item.title,
      ...(await requestMeta()),
    });
    invalidate(item.slug);
  });
}
`,
);

// ---- feature: components ----
create(
  `apps/web/src/features/${kp}/components/${ks}-card.tsx`,
  `import Link from "next/link";

import type { ${n.ps}Public } from "@eee/schemas";

import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export function ${n.ps}Card({ item, className }: { item: ${n.ps}Public; className?: string }) {
  return (
    <Link
      href={\`/${kp}/\${item.slug}\`}
      className={cn(
        "bg-card hover:bg-accent/40 group flex flex-col gap-1.5 rounded-xl border p-4 transition-colors",
        className,
      )}
    >
      <span className="num text-muted-foreground text-[11px]">{formatDate(item.publishedAt)}</span>
      <span className="group-hover:text-primary line-clamp-2 text-balance text-[15px] font-semibold leading-snug">
        {item.title}
      </span>
      {item.summary ? (
        <span className="text-muted-foreground line-clamp-3 text-[13px]">{item.summary}</span>
      ) : null}
    </Link>
  );
}
`,
);

create(
  `apps/web/src/features/${kp}/components/${kp}-browser.tsx`,
  `"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Inbox } from "lucide-react";

import type { Page, ${n.ps}Public } from "@eee/schemas";

import type { ColumnDef } from "@/components/admin/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { PagedList } from "@/components/shared/paged-list";
import { CardGridSkeleton } from "@/components/shared/skeletons";
import { formatDate } from "@/lib/format";
import { keys } from "@/lib/query/keys";

import { ${n.ps}Card } from "./${ks}-card";

export function ${n.pp}Browser({ initialPage }: { initialPage: Page<${n.ps}Public> }) {
  const params = useMemo(() => ({}), []);
  const columns = useMemo<ColumnDef<${n.ps}Public, unknown>[]>(
    () => [
      {
        id: "title",
        header: "Title",
        cell: ({ row }) => (
          <Link
            href={\`/${kp}/\${row.original.slug}\`}
            className="hover:text-primary block max-w-xl truncate font-medium"
          >
            {row.original.title}
          </Link>
        ),
      },
      {
        id: "published",
        header: "Published",
        cell: ({ row }) => (
          <span className="num text-muted-foreground text-xs">
            {formatDate(row.original.publishedAt)}
          </span>
        ),
      },
    ],
    [],
  );
  return (
    <PagedList<${n.ps}Public>
      queryKey={keys.${n.cp}.list(params)}
      path="/api/${kp}"
      params={params}
      initialPage={initialPage}
      pristine
      columns={columns}
      rowHref={(item) => \`/${kp}/\${item.slug}\`}
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4"
      renderItem={(item) => <${n.ps}Card key={item.id} item={item} />}
      skeleton={<CardGridSkeleton count={6} />}
      empty={
        <EmptyState
          icon={Inbox}
          title="Nothing here yet"
          description="Items appear as soon as they are published."
        />
      }
    />
  );
}
`,
);

create(
  `apps/web/src/features/${kp}/components/${ks}-detail.tsx`,
  `import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import type { ${n.ps}Public } from "@eee/schemas";

import { Container } from "@/components/shared/page-header";
import { RichText } from "@/components/shared/rich-text";
import { formatDate } from "@/lib/format";

export function ${n.ps}Detail({ item }: { item: ${n.ps}Public }) {
  return (
    <Container size="md" className="flex flex-col gap-8 py-10 sm:py-14">
      <Link
        href="/${kp}"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> ${n.lp}
      </Link>
      <header className="flex flex-col gap-3">
        <time dateTime={item.publishedAt ?? undefined} className="num text-muted-foreground text-sm">
          {formatDate(item.publishedAt)}
        </time>
        <h1 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
          {item.title}
        </h1>
        {item.summary ? (
          <p className="text-muted-foreground text-pretty text-lg">{item.summary}</p>
        ) : null}
        {item.authorName ? (
          <p className="text-muted-foreground text-sm">By {item.authorName}</p>
        ) : null}
      </header>
      <article>
        <RichText text={item.body} className="space-y-5 text-[16px] leading-relaxed" />
      </article>
    </Container>
  );
}
`,
);

create(
  `apps/web/src/features/${kp}/components/${ks}-form.tsx`,
  `"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Save } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import type { ${n.ps} } from "@eee/schemas";

import { FormSection } from "@/components/shared/form-section";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { save${n.ps}Action } from "@/features/${kp}/actions";
import { applyFieldErrors } from "@/lib/forms";

const schema = z.object({
  title: z.string().trim().min(3, "Add a title").max(200),
  summary: z.string().trim().max(600),
  body: z.string().trim().min(1, "Write some content").max(20_000),
});
type Values = z.infer<typeof schema>;

export function ${n.ps}Form({
  item,
  canPublish,
  backHref,
}: {
  item: ${n.ps} | null;
  canPublish: boolean;
  backHref: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: item?.title ?? "",
      summary: item?.summary ?? "",
      body: item?.body ?? "",
    },
  });

  function submit(status: "draft" | "published") {
    return form.handleSubmit((v) => {
      start(async () => {
        const res = await save${n.ps}Action({ id: item?.id ?? null, status, data: v });
        if (res.ok) {
          toast.success(status === "published" ? "Published" : "Draft saved");
          router.push(backHref);
          router.refresh();
        } else {
          applyFieldErrors(form, res.error.fieldErrors);
          toast.error(res.error.title, { description: res.error.description });
        }
      });
    })();
  }

  return (
    <Form {...form}>
      <form onSubmit={(e) => e.preventDefault()} className="flex flex-col gap-6" noValidate>
        <FormSection title="${n.ls}">
          <FormField
            control={form.control}
            name="title"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Title</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="summary"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Summary</FormLabel>
                <FormControl>
                  <Textarea rows={2} {...field} />
                </FormControl>
                <FormDescription>Shown in lists and link previews.</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="body"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Content</FormLabel>
                <FormControl>
                  <Textarea rows={14} {...field} />
                </FormControl>
                <FormDescription>
                  Supports headings (#), lists, **bold** and *italic*.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
        </FormSection>
        <div className="flex flex-wrap items-center justify-end gap-3">
          <Button type="button" variant="ghost" onClick={() => router.push(backHref)} disabled={pending}>
            Cancel
          </Button>
          <Button type="button" variant="outline" onClick={() => submit("draft")} disabled={pending}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} Save
            draft
          </Button>
          {canPublish ? (
            <Button type="button" onClick={() => submit("published")} disabled={pending} className="press">
              {pending ? <Loader2 className="size-4 animate-spin" /> : null}{" "}
              {item?.status === "published" ? "Save & keep published" : "Publish"}
            </Button>
          ) : null}
        </div>
      </form>
    </Form>
  );
}
`,
);

create(
  `apps/web/src/features/${kp}/components/${kp}-admin-table.tsx`,
  `"use client";

import { useMemo } from "react";
import Link from "next/link";
import { parseAsStringEnum, useQueryStates } from "nuqs";
import { Archive, Eye, EyeOff, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { publishStatus, type PublishStatus } from "@eee/schemas";

import { AdminTable } from "@/components/admin/admin-table";
import { ConfirmAction } from "@/components/admin/confirm-action";
import type { ColumnDef } from "@/components/admin/data-table";
import { PublishStatusChips } from "@/components/admin/status-chips";
import { StatusPill } from "@/components/shared/status-pill";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { delete${n.ps}Action, set${n.ps}StatusAction } from "@/features/${kp}/actions";
import { formatRelative } from "@/lib/format";
import { keys } from "@/lib/query/keys";
import type { ${n.ps}AdminRow } from "@/app/api/admin/${kp}/route";

export function ${n.pp}AdminTable({
  canPublish,
  canDelete,
}: {
  canPublish: boolean;
  canDelete: boolean;
}) {
  const [filters, setFilters] = useQueryStates({
    status: parseAsStringEnum([...publishStatus.options]),
  });
  const params = useMemo(() => ({ status: filters.status }), [filters]);
  const qc = useQueryClient();
  const router = useRouter();
  const run = async (
    p: Promise<{ ok: boolean; error?: { title: string; description?: string } }>,
    msg: string,
  ) => {
    const r = await p;
    if (r.ok) {
      toast.success(msg);
      void qc.invalidateQueries({ queryKey: ["admin", "table", "${kp}"] });
      router.refresh();
    } else toast.error(r.error?.title ?? "Something went wrong", { description: r.error?.description });
  };

  const columns = useMemo<ColumnDef<${n.ps}AdminRow, unknown>[]>(
    () => [
      {
        id: "title",
        header: "${n.ls}",
        accessorFn: (r) => r.title,
        cell: ({ row }) => (
          <div className="min-w-0 max-w-xl">
            <p className="truncate font-medium">{row.original.title}</p>
            {row.original.authorName ? (
              <p className="text-muted-foreground truncate text-xs">{row.original.authorName}</p>
            ) : null}
          </div>
        ),
      },
      {
        id: "status",
        header: "Status",
        accessorFn: (r) => r.status,
        cell: ({ row }) => <StatusPill status={row.original.status} />,
      },
      {
        id: "when",
        header: "Updated",
        accessorFn: (r) => r.updatedAt,
        cell: ({ row }) => (
          <span className="num text-muted-foreground text-xs">
            {formatRelative(row.original.updatedAt)}
          </span>
        ),
        meta: { className: "hidden md:table-cell" },
      },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        meta: { align: "right" as const },
        cell: ({ row }) => {
          const r = row.original;
          if (!canPublish && !canDelete) return null;
          return (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label="Actions" data-no-row>
                  <MoreHorizontal className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                {canPublish ? (
                  <>
                    {r.status === "published" ? (
                      <DropdownMenuItem
                        onSelect={() =>
                          void run(set${n.ps}StatusAction({ id: r.id, status: "draft" }), "Unpublished")
                        }
                      >
                        <EyeOff className="size-4" /> Unpublish
                      </DropdownMenuItem>
                    ) : (
                      <DropdownMenuItem
                        onSelect={() =>
                          void run(set${n.ps}StatusAction({ id: r.id, status: "published" }), "Published")
                        }
                      >
                        <Eye className="size-4" /> Publish
                      </DropdownMenuItem>
                    )}
                    {r.status !== "archived" ? (
                      <DropdownMenuItem
                        onSelect={() =>
                          void run(set${n.ps}StatusAction({ id: r.id, status: "archived" }), "Archived")
                        }
                      >
                        <Archive className="size-4" /> Archive
                      </DropdownMenuItem>
                    ) : null}
                  </>
                ) : null}
                {canDelete ? (
                  <>
                    <DropdownMenuSeparator />
                    <ConfirmAction
                      action={() => delete${n.ps}Action({ id: r.id })}
                      title="Delete this ${n.lsl}?"
                      description="This cannot be undone."
                      confirmLabel="Delete"
                      successMessage="${n.ls} deleted"
                      invalidate={[["admin", "table", "${kp}"]]}
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive w-full justify-start px-2 font-normal"
                    >
                      <Trash2 className="size-4" /> Delete
                    </ConfirmAction>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          );
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [canPublish, canDelete],
  );

  return (
    <AdminTable<${n.ps}AdminRow>
      queryKey={keys.admin.table("${kp}", params)}
      path="/api/admin/${kp}"
      params={params}
      columns={columns}
      rowHref={(r) => \`/portal/admin/${kp}/\${r.id}/edit\`}
      emptyMessage="Nothing matches."
      toolbar={
        <div className="flex flex-col gap-3">
          <div className="flex justify-end">
            <Button asChild className="press">
              <Link href="/portal/admin/${kp}/new">
                <Plus className="size-4" /> New ${n.lsl}
              </Link>
            </Button>
          </div>
          <PublishStatusChips
            value={filters.status ?? ""}
            onChange={(v) => void setFilters({ status: v ? (v as PublishStatus) : null })}
          />
        </div>
      }
    />
  );
}
`,
);

// ---- routes: API ----
create(
  `apps/web/src/app/api/${kp}/route.ts`,
  `import { list${n.pp} } from "@/features/${kp}/${kp}.repo";
import { ${n.cs}ListQuery } from "@/features/${kp}/params";
import { createListHandler } from "@/lib/api/list-handler";

export const GET = createListHandler(${n.cs}ListQuery, (p) =>
  list${n.pp}({ limit: p.limit, cursor: p.cursor ?? null }),
);
`,
);

create(
  `apps/web/src/app/api/admin/${kp}/route.ts`,
  `import { pageParams, publishStatus, type ${n.ps}Public } from "@eee/schemas";

import { list${n.pp} } from "@/features/${kp}/${kp}.repo";
import { createAdminListHandler } from "@/lib/api/admin-list-handler";

const query = pageParams.extend({ status: publishStatus.optional().nullable() });

export type ${n.ps}AdminRow = Pick<
  ${n.ps}Public,
  "id" | "slug" | "title" | "status" | "publishedAt" | "authorName" | "updatedAt"
>;

export const GET = createAdminListHandler("${kp}:draft", query, async (p) => {
  const page = await list${n.pp}({
    status: p.status ?? "all",
    limit: p.limit,
    cursor: p.cursor ?? null,
  });
  const items: ${n.ps}AdminRow[] = page.items.map((x) => ({
    id: x.id,
    slug: x.slug,
    title: x.title,
    status: x.status,
    publishedAt: x.publishedAt,
    authorName: x.authorName,
    updatedAt: x.updatedAt,
  }));
  return { ...page, items };
});
`,
);

// ---- routes: public pages ----
create(
  `apps/web/src/app/(public)/${kp}/page.tsx`,
  `import type { Metadata } from "next";

import { DEFAULT_PAGE_SIZE } from "@eee/schemas";

import { Container, PageHeader } from "@/components/shared/page-header";
import { ${n.pp}Browser } from "@/features/${kp}/components/${kp}-browser";
import { list${n.pp} } from "@/features/${kp}/${kp}.repo";

export const metadata: Metadata = {
  title: "${n.lp}",
  description: "${n.lp} from the Department of Electrical & Electronic Engineering.",
};
export const revalidate = 300;

export default async function ${n.pp}Page() {
  const initialPage = await list${n.pp}({ limit: DEFAULT_PAGE_SIZE });
  return (
    <Container className="flex flex-col gap-8 py-10 sm:py-14">
      <PageHeader
        eyebrow="${n.lp}"
        title="${n.lp}"
        description="Replace this line with a sentence that explains what visitors will find here."
      />
      <${n.pp}Browser initialPage={initialPage} />
    </Container>
  );
}
`,
);

create(
  `apps/web/src/app/(public)/${kp}/loading.tsx`,
  `import { PublicListSkeleton } from "@/components/shared/skeletons";

export default function Loading() {
  return <PublicListSkeleton filters={false} />;
}
`,
);

create(
  `apps/web/src/app/(public)/${kp}/[slug]/loading.tsx`,
  `import { PublicDetailSkeleton } from "@/components/shared/skeletons";

export default function Loading() {
  return <PublicDetailSkeleton />;
}
`,
);
create(
  `apps/web/src/app/(public)/${kp}/[slug]/page.tsx`,
  `import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ${n.ps}Detail } from "@/features/${kp}/components/${ks}-detail";
import { get${n.ps}BySlug, to${n.ps}Public } from "@/features/${kp}/${kp}.repo";

export const revalidate = 300;

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const item = await get${n.ps}BySlug(slug);
  if (!item || item.status !== "published") notFound();
  return { title: item.title, description: item.summary ?? undefined };
}

export default async function ${n.ps}Page({ params }: Props) {
  const { slug } = await params;
  const item = await get${n.ps}BySlug(slug);
  if (!item || item.status !== "published") notFound();
  return <${n.ps}Detail item={to${n.ps}Public(item)} />;
}
`,
);

// ---- routes: admin pages ----
create(
  `apps/web/src/app/portal/admin/${kp}/page.tsx`,
  `import type { Metadata } from "next";
import { Suspense } from "react";

import { can } from "@eee/rbac";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { TableSkeleton } from "@/components/shared/skeletons";
import { ${n.pp}AdminTable } from "@/features/${kp}/components/${kp}-admin-table";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "${n.lp}" };

export default async function Admin${n.pp}Page() {
  const viewer = await requirePermission("${kp}:draft");
  return (
    <div className="flex flex-col gap-6">
      <PortalPageHeader
        title="${n.lp}"
        description="Drafts are only visible here until published."
      />
      <Suspense fallback={<TableSkeleton rows={10} cols={4} />}>
        <${n.pp}AdminTable
          canPublish={can(viewer.role, "${kp}:publish")}
          canDelete={can(viewer.role, "${kp}:delete")}
        />
      </Suspense>
    </div>
  );
}
`,
);

create(
  `apps/web/src/app/portal/admin/${kp}/new/page.tsx`,
  `import type { Metadata } from "next";

import { can } from "@eee/rbac";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { ${n.ps}Form } from "@/features/${kp}/components/${ks}-form";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "New ${n.lsl}" };

export default async function New${n.ps}Page() {
  const viewer = await requirePermission("${kp}:draft");
  const canPublish = can(viewer.role, "${kp}:publish");
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PortalPageHeader
        title="New ${n.lsl}"
        description={
          canPublish ? "Save a draft or publish straight away." : "Your draft goes to the office for publishing."
        }
      />
      <${n.ps}Form item={null} canPublish={canPublish} backHref="/portal/admin/${kp}" />
    </div>
  );
}
`,
);

create(
  `apps/web/src/app/portal/admin/${kp}/[id]/edit/page.tsx`,
  `import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";

import { can } from "@eee/rbac";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { Button } from "@/components/ui/button";
import { ${n.ps}Form } from "@/features/${kp}/components/${ks}-form";
import { get${n.ps} } from "@/features/${kp}/${kp}.repo";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Edit ${n.lsl}" };

export default async function Edit${n.ps}Page({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requirePermission("${kp}:draft");
  const { id } = await params;
  const item = await get${n.ps}(id);
  if (!item) notFound();
  const canPublish = can(viewer.role, "${kp}:publish");
  if (!canPublish && (item.createdBy !== viewer.uid || item.status === "published")) notFound();
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <Link
        href="/portal/admin/${kp}"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> ${n.lp}
      </Link>
      <PortalPageHeader
        title="Edit ${n.lsl}"
        description={item.title}
        action={
          item.status === "published" ? (
            <Button variant="outline" size="sm" asChild>
              <Link href={\`/${kp}/\${item.slug}\`} target="_blank">
                <ExternalLink className="size-4" /> View
              </Link>
            </Button>
          ) : undefined
        }
      />
      <${n.ps}Form item={item} canPublish={canPublish} backHref="/portal/admin/${kp}" />
    </div>
  );
}
`,
);

for (const dir of ["new", "[id]"]) {
  create(
    `apps/web/src/app/portal/admin/${kp}/${dir}/loading.tsx`,
    `import { PortalFormPageSkeleton } from "@/components/shared/skeletons";

export default function Loading() {
  return <PortalFormPageSkeleton />;
}
`,
  );
}
/* ------------------------------------------------------------------ *
 * Registry patches (existing files)
 * ------------------------------------------------------------------ */

// schemas barrel + COLLECTIONS
patch("packages/schemas/src/index.ts", 'export * from "./misc";', `export * from "./${kp}";\n`, {
  marker: `export * from "./${kp}";`,
});
patch("packages/schemas/src/index.ts", '  searchDocs: "searchDocs",', `  ${n.cp}: "${n.cp}",\n`, {
  marker: `  ${n.cp}: "${n.cp}",`,
});

// RBAC permissions
patch(
  "packages/rbac/src/permissions.ts",
  "  // Inbox\n",
  `  // ${n.lp}\n  "${kp}:draft",\n  "${kp}:publish",\n  "${kp}:delete",\n\n`,
  { marker: `"${kp}:draft",` },
);
patch(
  "packages/rbac/src/permissions.ts",
  '  "inbox:view": "admin",',
  `  "${kp}:draft": "teacher",\n  "${kp}:publish": "admin",\n  "${kp}:delete": "admin",\n\n`,
  { marker: `"${kp}:draft": "teacher"` },
);

// Cache tag
patch(
  "apps/web/src/features/site/site.repo.ts",
  '  gallery: "gallery",\n',
  `  ${n.cp}: "${n.cp}",\n`,
  {
    where: "after",
    marker: `  ${n.cp}: "${n.cp}",`,
  },
);
// Query keys
patch(
  "apps/web/src/lib/query/keys.ts",
  "  search: (q: string, scope: string)",
  `  ${n.cp}: {\n    all: ["${n.cp}"] as const,\n    list: (params: Record<string, unknown>) => ["${n.cp}", "list", params] as const,\n  },\n`,
  { marker: `  ${n.cp}: {` },
);

// Portal navigation (admin group)
patch(
  "apps/web/src/config/nav.ts",
  '      {\n        label: "Inbox",',
  `      {\n        label: "${n.lp}",\n        href: "/portal/admin/${kp}",\n        icon: "file-text",\n        permission: "${kp}:publish",\n      },\n`,
  { marker: `href: "/portal/admin/${kp}"` },
);

// Firestore composite indexes (text insertion keeps the file's formatting)
patch(
  "firebase/firestore.indexes.json",
  /\n {2}\],\n {2}"fieldOverrides"/,
  `,\n    {\n      "collectionGroup": "${n.cp}",\n      "queryScope": "COLLECTION",\n      "fields": [\n        { "fieldPath": "status", "order": "ASCENDING" },\n        { "fieldPath": "publishedAt", "order": "DESCENDING" }\n      ]\n    },\n    {\n      "collectionGroup": "${n.cp}",\n      "queryScope": "COLLECTION",\n      "fields": [\n        { "fieldPath": "status", "order": "ASCENDING" },\n        { "fieldPath": "updatedAt", "order": "DESCENDING" }\n      ]\n    }`,
  { marker: `"collectionGroup": "${n.cp}"` },
);

/* ------------------------------------------------------------------ *
 * Write
 * ------------------------------------------------------------------ */

// The indexes patch was anchored at the start of "\n  ],"; the array's last object ends right
// before it, so the leading comma continues the list. Validate the JSON before touching disk.
try {
  JSON.parse(writes.get("firebase/firestore.indexes.json"));
} catch (e) {
  die(`Generated firestore.indexes.json is invalid (${e.message}). Nothing was written.`);
}

console.log(
  `\nScaffolding "${kp}" (singular "${ks}", collection "${n.cp}")${dryRun ? " [dry run]" : ""}\n`,
);
console.log("Create:");
for (const p of created) console.log(`  + ${p}`);
console.log("Patch:");
for (const p of patched) console.log(`  ~ ${p}`);

if (dryRun) {
  console.log("\nDry run: nothing written.");
  process.exit(0);
}

for (const [p, content] of writes) {
  fs.mkdirSync(path.dirname(rel(p)), { recursive: true });
  fs.writeFileSync(rel(p), content, "utf8");
}

const toFormat = [...writes.keys()].map((p) => p);
const fmt = spawnSync("pnpm", ["exec", "prettier", "--write", ...toFormat], {
  cwd: ROOT,
  stdio: "ignore",
  shell: process.platform === "win32",
});
if (fmt.status !== 0)
  console.warn("\n(prettier could not run; run `pnpm format` before committing)");

console.log(`
Done. Remaining steps (see .cursor/rules/feature-module.mdc):
  1. Tune the schema fields in packages/schemas/src/${kp}.ts, then the form, card and detail views.
  2. Review who may do what: packages/rbac/src/permissions.ts ("${kp}:draft | publish | delete").
  3. Optional, when the feature needs them:
     - full-text search: SearchType in schemas + search, ${n.cs}ToSearchDoc, apps/functions/src/lib/search-sync.ts
     - seed data: apps/web/src/lib/fixtures/generate.ts + seed.ts (original EEE copy only)
     - public nav / footer links: apps/web/src/config/nav.ts
  4. Add a Playwright flow in apps/web/e2e, then run: pnpm format:check && pnpm lint && pnpm typecheck && pnpm test
  5. Update the README collection/permission tables and add an ADR if the design is non-trivial.
`);
