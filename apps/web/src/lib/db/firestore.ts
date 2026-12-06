import "server-only";

import {
  FieldPath,
  FieldValue,
  type CollectionReference,
  type DocumentData,
  type Firestore,
  type Query,
  type Transaction,
  type WriteBatch,
} from "firebase-admin/firestore";

import { AppError } from "@/lib/errors/app-error";

import {
  isFieldOp,
  type Batch,
  type Collection,
  type Db,
  type QuerySpec,
  type Tx,
  type UpdateData,
  type WithId,
} from "./types";

function toFirestoreData(data: Record<string, unknown>): DocumentData {
  const out: DocumentData = {};
  for (const [k, v] of Object.entries(data)) {
    if (k === "id") continue;
    if (v === undefined) continue;
    if (isFieldOp(v)) {
      switch (v.__op) {
        case "increment":
          out[k] = FieldValue.increment(v.by);
          break;
        case "delete":
          out[k] = FieldValue.delete();
          break;
        case "arrayUnion":
          out[k] = FieldValue.arrayUnion(...v.values);
          break;
        case "arrayRemove":
          out[k] = FieldValue.arrayRemove(...v.values);
          break;
      }
    } else {
      out[k] = v;
    }
  }
  return out;
}

export function tieBreakDirection(spec: Pick<QuerySpec, "orderBy">): "asc" | "desc" {
  const last = spec.orderBy?.at(-1);
  return last?.[1] === "desc" ? "desc" : "asc";
}

function buildQuery(ref: CollectionReference, spec: QuerySpec): Query {
  let q: Query = ref;
  for (const [field, op, value] of spec.where ?? []) q = q.where(field, op, value);
  for (const [field, dir] of spec.orderBy ?? []) q = q.orderBy(field, dir ?? "asc");
  // Tie-break on the document id in the direction of the last sort field. That is Firestore's own
  // default, so an index ending in a DESC field serves the query without an explicit __name__ entry.
  q = q.orderBy(FieldPath.documentId(), tieBreakDirection(spec));
  if (spec.startAfter) q = q.startAfter(...spec.startAfter);
  if (spec.limit) q = q.limit(spec.limit);
  return q;
}

class FirestoreCollection<T extends WithId> implements Collection<T> {
  readonly ref: CollectionReference;
  constructor(
    private readonly fs: Firestore,
    readonly path: string,
  ) {
    this.ref = fs.collection(path);
  }

  async get(id: string) {
    const snap = await this.ref.doc(id).get();
    return snap.exists ? ({ ...snap.data(), id: snap.id } as T) : null;
  }

  async getMany(ids: string[]) {
    if (ids.length === 0) return [];
    const snaps = await this.fs.getAll(...ids.map((id) => this.ref.doc(id)));
    return snaps.flatMap((s) => (s.exists ? [{ ...s.data(), id: s.id } as T] : []));
  }

  async set(id: string, data: Omit<T, "id"> & Partial<WithId>) {
    await this.ref.doc(id).set(toFirestoreData(data as Record<string, unknown>));
  }

  async update(id: string, data: UpdateData<T>) {
    try {
      await this.ref.doc(id).update(toFirestoreData(data as Record<string, unknown>));
    } catch (e) {
      if ((e as { code?: number }).code === 5)
        throw new AppError("not-found", `No document ${this.path}/${id}`);
      throw e;
    }
  }

  async delete(id: string) {
    await this.ref.doc(id).delete();
  }

  async query(spec: QuerySpec = {}) {
    const snap = await buildQuery(this.ref, spec).get();
    return snap.docs.map((d) => ({ ...d.data(), id: d.id }) as T);
  }

  async count(spec: Pick<QuerySpec, "where"> = {}) {
    let q: Query = this.ref;
    for (const [field, op, value] of spec.where ?? []) q = q.where(field, op, value);
    const agg = await q.count().get();
    return agg.data().count;
  }

  sub<S extends WithId>(id: string, name: string): Collection<S> {
    return new FirestoreCollection<S>(this.fs, `${this.path}/${id}/${name}`);
  }
}

class FirestoreBatch implements Batch {
  constructor(
    private readonly fs: Firestore,
    private readonly wb: WriteBatch = fs.batch(),
  ) {}
  set<T extends WithId>(col: Collection<T>, id: string, data: Omit<T, "id"> & Partial<WithId>) {
    this.wb.set(
      this.fs.collection(col.path).doc(id),
      toFirestoreData(data as Record<string, unknown>),
    );
    return this;
  }
  update<T extends WithId>(col: Collection<T>, id: string, data: UpdateData<T>) {
    this.wb.update(
      this.fs.collection(col.path).doc(id),
      toFirestoreData(data as Record<string, unknown>),
    );
    return this;
  }
  delete<T extends WithId>(col: Collection<T>, id: string) {
    this.wb.delete(this.fs.collection(col.path).doc(id));
    return this;
  }
  async commit() {
    await this.wb.commit();
  }
}

export class FirestoreDb implements Db {
  readonly kind = "firestore" as const;
  constructor(private readonly fs: Firestore) {}

  collection<T extends WithId>(name: string): Collection<T> {
    return new FirestoreCollection<T>(this.fs, name);
  }
  batch(): Batch {
    return new FirestoreBatch(this.fs);
  }
  async transaction<R>(fn: (tx: Tx) => Promise<R>): Promise<R> {
    return this.fs.runTransaction(async (t: Transaction) => {
      const tx: Tx = {
        get: async (col, id) => {
          const snap = await t.get(this.fs.collection(col.path).doc(id));
          return snap.exists ? ({ ...snap.data(), id: snap.id } as never) : null;
        },
        set: (col, id, data) =>
          void t.set(
            this.fs.collection(col.path).doc(id),
            toFirestoreData(data as Record<string, unknown>),
          ),
        update: (col, id, data) =>
          void t.update(
            this.fs.collection(col.path).doc(id),
            toFirestoreData(data as Record<string, unknown>),
          ),
        delete: (col, id) => void t.delete(this.fs.collection(col.path).doc(id)),
      };
      return fn(tx);
    });
  }
  now() {
    return new Date().toISOString();
  }
}
