import { z } from "zod";

/** Rows per page offered in every list. The first entry is the default. */
export const PAGE_SIZES = [10, 20, 30, 50] as const;
export type PageSize = (typeof PAGE_SIZES)[number];
export const DEFAULT_PAGE_SIZE: PageSize = 10;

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
