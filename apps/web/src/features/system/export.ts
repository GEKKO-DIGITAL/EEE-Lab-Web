import "server-only";

import { COLLECTIONS } from "@eee/schemas";

import { getDb } from "@/lib/db";

/** What may be exported, and which fields are stripped so secrets never leave the server. */
export const EXPORTABLE = {
  people: {
    collection: COLLECTIONS.people,
    label: "People",
    omit: ["searchTokens", "tenantId", "claimEmails", "userUid"],
  },
  papers: {
    collection: COLLECTIONS.papers,
    label: "Papers",
    omit: ["searchTokens", "titleLower", "tenantId"],
  },
  events: { collection: COLLECTIONS.events, label: "Events", omit: ["searchTokens", "tenantId"] },
  news: { collection: COLLECTIONS.news, label: "News", omit: ["searchTokens", "tenantId"] },
  projects: {
    collection: COLLECTIONS.projects,
    label: "Projects",
    omit: ["searchTokens", "tenantId"],
  },
  achievements: { collection: COLLECTIONS.achievements, label: "Achievements", omit: ["tenantId"] },
  researchAreas: {
    collection: COLLECTIONS.researchAreas,
    label: "Research areas",
    omit: ["tenantId"],
  },
  opportunities: {
    collection: COLLECTIONS.opportunities,
    label: "Opportunities",
    omit: ["searchTokens", "tenantId", "postedByUid"],
  },
  messages: { collection: COLLECTIONS.messages, label: "Inbox messages", omit: ["ip", "tenantId"] },
  accounts: {
    collection: COLLECTIONS.users,
    label: "Accounts",
    omit: ["sessionVersion", "providers", "tenantId", "photoURL", "proof"],
  },
  auditLogs: {
    collection: COLLECTIONS.auditLogs,
    label: "Activity log",
    omit: ["tenantId", "userAgent", "ip"],
    orderField: "at",
  },
} as const;
export type ExportKey = keyof typeof EXPORTABLE;
export const EXPORT_KEYS = Object.keys(EXPORTABLE) as ExportKey[];

const PAGE = 500;
const MAX_ROWS = 20_000;

/** Streams a whole collection in id-ordered pages (bounded). */
export async function* iterateCollection(key: ExportKey): AsyncGenerator<Record<string, unknown>> {
  const spec: { collection: string; omit: readonly string[]; orderField?: string } =
    EXPORTABLE[key];
  const orderField = spec.orderField ?? "createdAt";
  const db = await getDb();
  const col = db.collection<{ id: string } & Record<string, unknown>>(spec.collection);
  let cursor: unknown[] | undefined;
  let total = 0;
  for (;;) {
    const rows = await col.query({
      orderBy: [[orderField, "asc"]],
      limit: PAGE,
      startAfter: cursor,
    });
    for (const r of rows) {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(r))
        if (!(spec.omit as readonly string[]).includes(k)) out[k] = v;
      yield out;
      if (++total >= MAX_ROWS) return;
    }
    if (rows.length < PAGE) return;
    const last = rows[rows.length - 1]!;
    cursor = [last[orderField] ?? null, last.id];
  }
}

// eslint-disable-next-line no-control-regex -- deliberately matching leading control chars
const FORMULA_LEAD_RE = /^[\s\u0000-\u001f]*[=+\-@\t\r]/;

const esc = (v: unknown) => {
  const raw =
    v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
  const safe = FORMULA_LEAD_RE.test(raw) ? `'${raw}` : raw;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function toCsvHeader(cols: string[]) {
  return cols.map((c) => esc(c)).join(",") + "\n";
}

export function toCsvLine(cols: string[], row: Record<string, unknown>) {
  return cols.map((c) => esc(row[c])).join(",") + "\n";
}
