/**
 * Centralised query-key factory. Every TanStack Query key in the app is built
 * here so invalidation is predictable (`queryClient.invalidateQueries({ queryKey: keys.people.all })`).
 */
export const keys = {
  people: {
    all: ["people"] as const,
    list: (params: Record<string, unknown>) => ["people", "list", params] as const,
    detail: (slug: string) => ["people", "detail", slug] as const,
  },
  papers: {
    all: ["papers"] as const,
    list: (params: Record<string, unknown>) => ["papers", "list", params] as const,
    detail: (id: string) => ["papers", "detail", id] as const,
  },
  events: {
    all: ["events"] as const,
    list: (params: Record<string, unknown>) => ["events", "list", params] as const,
    detail: (slug: string) => ["events", "detail", slug] as const,
  },
  news: {
    all: ["news"] as const,
    list: (params: Record<string, unknown>) => ["news", "list", params] as const,
  },
  projects: {
    all: ["projects"] as const,
    list: (params: Record<string, unknown>) => ["projects", "list", params] as const,
    mine: ["projects", "mine"] as const,
  },
  opportunities: {
    all: ["opportunities"] as const,
    list: (params: Record<string, unknown>) => ["opportunities", "list", params] as const,
  },
  search: (q: string, scope: string) => ["search", scope, q] as const,
  me: ["me"] as const,
  admin: {
    registrations: (params: Record<string, unknown>) => ["admin", "registrations", params] as const,
    graduations: (params: Record<string, unknown>) => ["admin", "graduations", params] as const,
    accounts: (params: Record<string, unknown>) => ["admin", "accounts", params] as const,
    inbox: (params: Record<string, unknown>) => ["admin", "inbox", params] as const,
    audit: (params: Record<string, unknown>) => ["admin", "audit", params] as const,
    review: (params: Record<string, unknown>) => ["admin", "review", params] as const,
    invites: (params: Record<string, unknown>) => ["admin", "invites", params] as const,
    /** Generic admin content tables: `keys.admin.table("papers", params)`. */
    table: (collection: string, params: Record<string, unknown>) =>
      ["admin", "table", collection, params] as const,
    stats: ["admin", "stats"] as const,
  },
} as const;
