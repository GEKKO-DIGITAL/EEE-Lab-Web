import "server-only";

import { createHash } from "node:crypto";

import { COLLECTIONS } from "@eee/schemas";

import { getDb } from "@/lib/db";
import { AppError } from "@/lib/errors/app-error";

/**
 * Authoritative upload-ownership ledger (`mediaUploads/{hash(path)}`).
 *
 * Supabase `info()`/`list()` can omit custom object metadata, so ownership and the
 * committed flag are also recorded in Firestore at upload time and claimed atomically
 * here. Storage metadata stays as a secondary signal for orphan cleanup.
 */
type UploadRecord = {
  id: string;
  path: string;
  kind: string;
  uploadedBy: string;
  committed: boolean;
  createdAt: string;
  updatedAt: string;
};

const ledgerId = (path: string) => createHash("sha256").update(path).digest("hex").slice(0, 40);

async function ledger() {
  const db = await getDb();
  return { db, col: db.collection<UploadRecord>(COLLECTIONS.mediaUploads) };
}

export async function recordUpload(path: string, kind: string, uploadedBy: string) {
  const { db, col } = await ledger();
  const now = db.now();
  await col.set(ledgerId(path), {
    path,
    kind,
    uploadedBy,
    committed: false,
    createdAt: now,
    updatedAt: now,
  });
}

/**
 * Atomically claim an upload. Returns `"claimed"` when the ledger entry was found and
 * claimed, or `"no-record"` for legacy objects uploaded before the ledger existed (the
 * caller then falls back to fail-closed storage-metadata checks).
 */
export async function claimUploadRecord(opts: {
  path: string;
  kind: string;
  actorUid: string;
  canOverrideOwner?: boolean;
  messages: { mismatch: string; inUse: string; field: string };
}): Promise<"claimed" | "no-record"> {
  const { db, col } = await ledger();
  const id = ledgerId(opts.path);
  const fieldErrors = (msg: string) => ({ fieldErrors: { [opts.messages.field]: msg } });
  return db.transaction(async (tx) => {
    const rec = await tx.get(col, id);
    if (!rec) return "no-record" as const;
    if (rec.kind !== opts.kind) {
      throw new AppError("validation", "Uploaded file kind mismatch", {
        ...fieldErrors(opts.messages.mismatch),
        userMessage: opts.messages.mismatch,
      });
    }
    if (rec.committed) {
      throw new AppError("validation", "Uploaded file already committed", {
        ...fieldErrors(opts.messages.inUse),
        userMessage: opts.messages.inUse,
      });
    }
    if (!opts.canOverrideOwner && rec.uploadedBy !== opts.actorUid) {
      throw new AppError("forbidden", "Uploaded file belongs to another user");
    }
    tx.update(col, id, { committed: true, updatedAt: db.now() });
    return "claimed" as const;
  });
}

/** Best-effort: mark an upload claimable again (failed save rollback). */
export async function releaseUploadRecord(path: string) {
  const { db, col } = await ledger();
  try {
    await col.update(ledgerId(path), { committed: false, updatedAt: db.now() });
  } catch {
    /* legacy object without a ledger entry */
  }
}

/** Best-effort: forget an upload once the object itself is deleted. */
export async function forgetUploadRecord(path: string) {
  const { col } = await ledger();
  try {
    await col.delete(ledgerId(path));
  } catch {
    /* already gone */
  }
}
