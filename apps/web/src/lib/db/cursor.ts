import type { OrderBy, QuerySpec, WithId } from "./types";

/**
 * Opaque cursors: base64url(JSON([...orderByValues, id])). They carry no
 * secrets (only values the client already sees) and are validated on decode.
 */
export function encodeCursor(values: unknown[]): string {
  return Buffer.from(JSON.stringify(values), "utf8").toString("base64url");
}

export function decodeCursor(
  cursor: string | null | undefined,
  expectedLength: number,
): unknown[] | undefined {
  if (!cursor) return undefined;
  try {
    const parsed: unknown = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    if (!Array.isArray(parsed) || parsed.length !== expectedLength) return undefined;
    return parsed;
  } catch {
    return undefined;
  }
}

function getPath(obj: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((acc, key) => {
    if (acc && typeof acc === "object") return (acc as Record<string, unknown>)[key];
    return undefined;
  }, obj);
}

/** Build the cursor for the item that ends a page. */
export function cursorFor<T extends WithId>(item: T, orderBy: OrderBy[]): string {
  return encodeCursor([...orderBy.map(([field]) => getPath(item, field)), item.id]);
}

/**
 * Fetch `limit + 1` docs to learn whether another page exists without a count query.
 */
export function pageSpec(spec: QuerySpec, limit: number, cursor?: string | null): QuerySpec {
  const orderBy = spec.orderBy ?? [];
  return {
    ...spec,
    orderBy,
    limit: limit + 1,
    startAfter: decodeCursor(cursor, orderBy.length + 1),
  };
}

export function toPage<T extends WithId, R = T>(
  rows: T[],
  limit: number,
  orderBy: OrderBy[],
  map: (row: T) => R = (r) => r as unknown as R,
): { items: R[]; nextCursor: string | null } {
  const hasMore = rows.length > limit;
  const slice = hasMore ? rows.slice(0, limit) : rows;
  const last = slice[slice.length - 1];
  return {
    items: slice.map(map),
    nextCursor: hasMore && last ? cursorFor(last, orderBy) : null,
  };
}
