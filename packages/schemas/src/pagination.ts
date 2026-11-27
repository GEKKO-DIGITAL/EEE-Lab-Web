import { z } from "zod";

export const PAGE_SIZES = [12, 24, 48] as const;
export const DEFAULT_PAGE_SIZE = 24;

export const pageParams = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(DEFAULT_PAGE_SIZE),
  /** Opaque, base64url-encoded cursor produced by the previous page. */
  cursor: z.string().max(2000).optional().nullable(),
});
export type PageParams = z.infer<typeof pageParams>;

export type Page<T> = {
  items: T[];
  nextCursor: string | null;
  /** Present only when cheap to know (e.g. memory source or counters). */
  total?: number;
};

export function emptyPage<T>(): Page<T> {
  return { items: [], nextCursor: null };
}
