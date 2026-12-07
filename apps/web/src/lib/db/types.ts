/**
 * A deliberately small query surface that both Firestore and the in-memory
 * fixture store implement. Anything Firestore cannot do efficiently (joins,
 * OR across fields, full-text) is intentionally absent, so code written
 * against the memory store never silently degrades in production.
 */
export type WhereOp =
  "==" | "!=" | "<" | "<=" | ">" | ">=" | "in" | "not-in" | "array-contains" | "array-contains-any";

export type Where = readonly [field: string, op: WhereOp, value: unknown];
export type OrderBy = readonly [field: string, direction?: "asc" | "desc"];

export type QuerySpec = {
  where?: Where[];
  orderBy?: OrderBy[];
  limit?: number;
  /** Values for each orderBy field, followed by the document id. */
  startAfter?: unknown[];
};

export type WithId = { id: string };

/** Marker for atomic increments in `update`. */
export type IncrementOp = { readonly __op: "increment"; readonly by: number };
export type DeleteFieldOp = { readonly __op: "delete" };
export type ArrayUnionOp = { readonly __op: "arrayUnion"; readonly values: unknown[] };
export type ArrayRemoveOp = { readonly __op: "arrayRemove"; readonly values: unknown[] };
export type FieldOp = IncrementOp | DeleteFieldOp | ArrayUnionOp | ArrayRemoveOp;

export type UpdateData<T> = { [K in keyof T]?: T[K] | FieldOp } & Record<string, unknown>;

export interface Collection<T extends WithId> {
  readonly path: string;
  get(id: string): Promise<T | null>;
  getMany(ids: string[]): Promise<T[]>;
  /** Create or replace. */
  set(id: string, data: Omit<T, "id"> & Partial<WithId>): Promise<void>;
  /** Shallow merge of top-level fields; supports FieldOps. Throws not-found if missing. */
  update(id: string, data: UpdateData<T>): Promise<void>;
  delete(id: string): Promise<void>;
  query(spec?: QuerySpec): Promise<T[]>;
  count(spec?: Pick<QuerySpec, "where">): Promise<number>;
  sub<S extends WithId>(id: string, name: string): Collection<S>;
}

export interface Batch {
  set<T extends WithId>(
    col: Collection<T>,
    id: string,
    data: Omit<T, "id"> & Partial<WithId>,
  ): Batch;
  update<T extends WithId>(col: Collection<T>, id: string, data: UpdateData<T>): Batch;
  delete<T extends WithId>(col: Collection<T>, id: string): Batch;
  commit(): Promise<void>;
}

export interface Db {
  readonly kind: "memory" | "firestore";
  collection<T extends WithId>(name: string): Collection<T>;
  batch(): Batch;
  /** Run `fn` with a snapshot-consistent read/write (Firestore transaction). */
  transaction<R>(fn: (tx: Tx) => Promise<R>): Promise<R>;
  /** Server timestamp as ISO string (now). Kept as a function for test clocks. */
  now(): string;
}

export interface Tx {
  get<T extends WithId>(col: Collection<T>, id: string): Promise<T | null>;
  set<T extends WithId>(
    col: Collection<T>,
    id: string,
    data: Omit<T, "id"> & Partial<WithId>,
  ): void;
  update<T extends WithId>(col: Collection<T>, id: string, data: UpdateData<T>): void;
  delete<T extends WithId>(col: Collection<T>, id: string): void;
}

export const inc = (by = 1): IncrementOp => ({ __op: "increment", by });
export const deleteField = (): DeleteFieldOp => ({ __op: "delete" });
export const arrayUnion = (...values: unknown[]): ArrayUnionOp => ({ __op: "arrayUnion", values });
export const arrayRemove = (...values: unknown[]): ArrayRemoveOp => ({
  __op: "arrayRemove",
  values,
});

export function isFieldOp(v: unknown): v is FieldOp {
  return typeof v === "object" && v !== null && "__op" in v;
}
