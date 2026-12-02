import { getApps, initializeApp } from "firebase-admin/app";
import {
  FieldValue,
  getFirestore,
  type DocumentSnapshot,
  type Firestore,
} from "firebase-admin/firestore";

/** Single Admin app per instance; credentials come from the runtime service account. */
export function app() {
  return getApps()[0] ?? initializeApp();
}

let fs: Firestore | null = null;
export function db(): Firestore {
  if (!fs) {
    fs = getFirestore(app());
    fs.settings({ ignoreUndefinedProperties: true });
  }
  return fs;
}

export { FieldValue };

export const TENANT = "eee";

export function nowIso() {
  return new Date().toISOString();
}

/** Snapshot → typed doc with `id`, or null when it doesn't exist. */
export function docOf<T extends { id: string }>(snap: DocumentSnapshot | undefined): T | null {
  if (!snap?.exists) return null;
  return { ...(snap.data() as Omit<T, "id">), id: snap.id } as T;
}

/** Commit `ops` in chunks so we never exceed Firestore's 500-writes-per-batch limit. */
export async function commitInChunks(
  ops: Array<(b: FirebaseFirestore.WriteBatch) => void>,
  size = 400,
) {
  for (let i = 0; i < ops.length; i += size) {
    const batch = db().batch();
    for (const op of ops.slice(i, i + size)) op(batch);
    await batch.commit();
  }
}
