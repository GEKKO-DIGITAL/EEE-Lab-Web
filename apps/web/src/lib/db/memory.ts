import { AppError } from "@/lib/errors/app-error";

import {
  isFieldOp,
  type Batch,
  type Collection,
  type Db,
  type OrderBy,
  type QuerySpec,
  type Tx,
  type UpdateData,
  type Where,
  type WithId,
} from "./types";

type Store = Map<string, Map<string, Record<string, unknown>>>;

function getPath(obj: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((acc, key) => {
    if (acc && typeof acc === "object") return (acc as Record<string, unknown>)[key];
    return undefined;
  }, obj);
}

function cmp(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a === undefined || a === null) return -1;
  if (b === undefined || b === null) return 1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (typeof a === "boolean" && typeof b === "boolean") return Number(a) - Number(b);
  return String(a) < String(b) ? -1 : 1;
}

function matches(doc: Record<string, unknown>, [field, op, value]: Where): boolean {
  const v = getPath(doc, field);
  switch (op) {
    case "==":
      return v === value;
    case "!=":
      return v !== value;
    case "<":
      return v !== undefined && cmp(v, value) < 0;
    case "<=":
      return v !== undefined && cmp(v, value) <= 0;
    case ">":
      return v !== undefined && cmp(v, value) > 0;
    case ">=":
      return v !== undefined && cmp(v, value) >= 0;
    case "in":
      return Array.isArray(value) && value.includes(v);
    case "not-in":
      return Array.isArray(value) && !value.includes(v);
    case "array-contains":
      return Array.isArray(v) && v.includes(value);
    case "array-contains-any":
      return Array.isArray(v) && Array.isArray(value) && value.some((x) => v.includes(x));
  }
}

function applyOps(target: Record<string, unknown>, data: Record<string, unknown>) {
  for (const [k, v] of Object.entries(data)) {
    if (isFieldOp(v)) {
      switch (v.__op) {
        case "increment":
          target[k] = (Number(target[k]) || 0) + v.by;
          break;
        case "delete":
          delete target[k];
          break;
        case "arrayUnion": {
          const cur = Array.isArray(target[k]) ? [...(target[k] as unknown[])] : [];
          for (const x of v.values) if (!cur.includes(x)) cur.push(x);
          target[k] = cur;
          break;
        }
        case "arrayRemove": {
          const cur = Array.isArray(target[k]) ? (target[k] as unknown[]) : [];
          target[k] = cur.filter((x) => !v.values.includes(x));
          break;
        }
      }
    } else {
      target[k] = v;
    }
  }
}

function clone<T>(v: T): T {
  return structuredClone(v);
}

class MemoryCollection<T extends WithId> implements Collection<T> {
  constructor(
    private readonly store: Store,
    readonly path: string,
  ) {}

  private table() {
    let t = this.store.get(this.path);
    if (!t) {
      t = new Map();
      this.store.set(this.path, t);
    }
    return t;
  }

  async get(id: string) {
    const row = this.table().get(id);
    return row ? (clone({ ...row, id }) as T) : null;
  }

  async getMany(ids: string[]) {
    const t = this.table();
    return ids.flatMap((id) => {
      const row = t.get(id);
      return row ? [clone({ ...row, id }) as T] : [];
    });
  }

  async set(id: string, data: Omit<T, "id"> & Partial<WithId>) {
    const { id: _ignored, ...rest } = data as Record<string, unknown>;
    this.table().set(id, clone(rest));
  }

  async update(id: string, data: UpdateData<T>) {
    const row = this.table().get(id);
    if (!row) throw new AppError("not-found", `No document ${this.path}/${id}`);
    applyOps(row, clone(data) as Record<string, unknown>);
  }

  async delete(id: string) {
    this.table().delete(id);
    // Drop subcollections too (Firestore does not, but it keeps fixtures tidy).
    for (const key of [...this.store.keys()]) {
      if (key.startsWith(`${this.path}/${id}/`)) this.store.delete(key);
    }
  }

  async query(spec: QuerySpec = {}) {
    const where = spec.where ?? [];
    // Same id tie-break as Firestore: the direction of the last sort field.
    const last = spec.orderBy?.at(-1);
    const orderBy: OrderBy[] = [
      ...(spec.orderBy ?? []),
      ["id", last?.[1] === "desc" ? "desc" : "asc"],
    ];
    let rows = [...this.table().entries()].map(
      ([id, row]) => ({ ...row, id }) as Record<string, unknown>,
    );
    rows = rows.filter((r) => where.every((w) => matches(r, w)));
    rows.sort((a, b) => {
      for (const [field, dir] of orderBy) {
        const c = cmp(getPath(a, field), getPath(b, field));
        if (c !== 0) return dir === "desc" ? -c : c;
      }
      return 0;
    });
    if (spec.startAfter) {
      const after = spec.startAfter;
      const idx = rows.findIndex((r) => {
        for (let i = 0; i < orderBy.length; i++) {
          const entry = orderBy[i]!;
          const c = cmp(getPath(r, entry[0]), after[i]);
          if (c !== 0) return false;
        }
        return true;
      });
      if (idx >= 0) rows = rows.slice(idx + 1);
      else {
        // Cursor not found exactly: skip everything that sorts at or before it.
        rows = rows.filter((r) => {
          for (let i = 0; i < orderBy.length; i++) {
            const entry = orderBy[i]!;
            const c = cmp(getPath(r, entry[0]), after[i]);
            const dir = entry[1] === "desc" ? -1 : 1;
            if (c !== 0) return c * dir > 0;
          }
          return false;
        });
      }
    }
    if (spec.limit) rows = rows.slice(0, spec.limit);
    return clone(rows) as T[];
  }

  async count(spec: Pick<QuerySpec, "where"> = {}) {
    const where = spec.where ?? [];
    let n = 0;
    for (const [id, row] of this.table()) if (where.every((w) => matches({ ...row, id }, w))) n++;
    return n;
  }

  sub<S extends WithId>(id: string, name: string): Collection<S> {
    return new MemoryCollection<S>(this.store, `${this.path}/${id}/${name}`);
  }
}

class MemoryBatch implements Batch {
  private ops: Array<() => Promise<void>> = [];
  set<T extends WithId>(col: Collection<T>, id: string, data: Omit<T, "id"> & Partial<WithId>) {
    this.ops.push(() => col.set(id, data));
    return this;
  }
  update<T extends WithId>(col: Collection<T>, id: string, data: UpdateData<T>) {
    this.ops.push(() => col.update(id, data));
    return this;
  }
  delete<T extends WithId>(col: Collection<T>, id: string) {
    this.ops.push(() => col.delete(id));
    return this;
  }
  async commit() {
    for (const op of this.ops) await op();
    this.ops = [];
  }
}

export class MemoryDb implements Db {
  readonly kind = "memory" as const;
  constructor(private readonly store: Store = new Map()) {}

  collection<T extends WithId>(name: string): Collection<T> {
    return new MemoryCollection<T>(this.store, name);
  }
  batch(): Batch {
    return new MemoryBatch();
  }
  /**
   * Transactions run one at a time so concurrent read-then-write flows (double approve,
   * double submit) behave like Firestore's optimistic retry instead of racing.
   */
  private txQueue: Promise<unknown> = Promise.resolve();

  async transaction<R>(fn: (tx: Tx) => Promise<R>): Promise<R> {
    const run = async () => {
      const batch = this.batch();
      const tx: Tx = {
        get: (col, id) => col.get(id),
        set: (col, id, data) => void batch.set(col, id, data),
        update: (col, id, data) => void batch.update(col, id, data),
        delete: (col, id) => void batch.delete(col, id),
      };
      const result = await fn(tx);
      await batch.commit();
      return result;
    };
    const next = this.txQueue.then(run, run);
    this.txQueue = next.catch(() => undefined);
    return next;
  }
  now() {
    return new Date().toISOString();
  }

  /** Testing/seeding helpers. */
  clear() {
    this.store.clear();
  }
  size(name: string) {
    return this.store.get(name)?.size ?? 0;
  }
}
