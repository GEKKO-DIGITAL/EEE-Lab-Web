import "server-only";

import { randomBytes } from "node:crypto";

import type { MediaKind, User } from "@eee/schemas";

import { AppError } from "@/lib/errors/app-error";
import { claimUploadRecord, forgetUploadRecord, releaseUploadRecord } from "@/lib/media/ledger";
import {
  cvPathOf,
  deleteObject,
  mediaPathOf,
  objectMeta,
  parseCvPath,
  parseMediaPath,
  setObjectMeta,
} from "@/lib/storage";

export type CommittedMedia = {
  path: string;
  width: number;
  height: number;
};

/**
 * Verify an uploaded mediaId belongs to the expected kind, is uncommitted
 * (single-use, preventing cross-record reference hijacking), and belongs to the
 * uploader (or staff with override permission), then mark it committed.
 *
 * Concurrency: write a unique `claimToken`, then re-read. Only the writer whose
 * token sticks wins (Supabase has no GCS-style metageneration precondition).
 * Memory mode still uses metageneration as an extra guard.
 */
export async function claimUploadedMedia(opts: {
  kind: MediaKind;
  mediaId: string;
  actor: Pick<User, "uid">;
  canOverrideOwner?: boolean;
}): Promise<CommittedMedia> {
  const path = mediaPathOf(opts.kind, opts.mediaId);
  const meta = await objectMeta(path);
  const expiredMsg = "That uploaded image has expired. Please upload it again.";
  const mismatchMsg = "That image cannot be used here. Please upload a new one.";
  const inUseMsg = "That uploaded image is already in use. Please upload a new one.";
  if (!meta) {
    throw new AppError("validation", "Uploaded image not found", {
      fieldErrors: { cover: expiredMsg },
      userMessage: expiredMsg,
    });
  }
  const ledger = await claimUploadRecord({
    path,
    kind: opts.kind,
    actorUid: opts.actor.uid,
    canOverrideOwner: opts.canOverrideOwner,
    messages: { mismatch: mismatchMsg, inUse: inUseMsg, field: "cover" },
  });
  if (ledger === "no-record") {
    if (meta.metadata.kind !== opts.kind) {
      throw new AppError("validation", "Uploaded image kind mismatch", {
        fieldErrors: { cover: mismatchMsg },
        userMessage: mismatchMsg,
      });
    }
    if (meta.metadata.committed !== "false") {
      throw new AppError("validation", "Uploaded image already committed", {
        fieldErrors: { cover: inUseMsg },
        userMessage: inUseMsg,
      });
    }
    // Fail closed: when Storage omits ownership metadata, only staff with override rights may claim.
    // Prevents another user from claiming (then replacing/deleting) a victim's committed photo.
    if (!opts.canOverrideOwner && meta.metadata.uploadedBy !== opts.actor.uid) {
      throw new AppError("forbidden", "Uploaded image belongs to another user");
    }
  }
  if (ledger === "claimed") {
    // The ledger transaction is authoritative; mirror the flag onto the object for cleanup jobs.
    await setObjectMeta(path, { committed: "true" }, { baseMetadata: meta.metadata }).catch((e) =>
      console.warn("[media] could not mirror committed flag", path, e),
    );
    return {
      path,
      width: Math.max(1, Number(meta.metadata.width) || 1600),
      height: Math.max(1, Number(meta.metadata.height) || 1067),
    };
  }
  const claimToken = randomBytes(12).toString("base64url");
  const claimed = await setObjectMeta(
    path,
    { committed: "true", claimToken },
    { ifMetagenerationMatch: meta.metageneration, baseMetadata: meta.metadata },
  );
  if (!claimed) {
    throw new AppError("validation", "Uploaded image already committed", {
      fieldErrors: { cover: inUseMsg },
      userMessage: inUseMsg,
    });
  }
  const after = await objectMeta(path);
  // Supabase list/info sometimes omits custom metadata after upsert; trust a successful write
  // unless another claimer's token is visible (lost the race).
  if (after?.metadata.claimToken && after.metadata.claimToken !== claimToken) {
    throw new AppError("validation", "Uploaded image already committed", {
      fieldErrors: { cover: inUseMsg },
      userMessage: inUseMsg,
    });
  }
  if (
    after &&
    after.metadata.committed &&
    after.metadata.committed !== "true" &&
    after.metadata.committed !== "false"
  ) {
    console.warn("[media] unexpected committed flag after claim", path, after.metadata.committed);
  }
  const width = Math.max(1, Number(meta.metadata.width) || 1600);
  const height = Math.max(1, Number(meta.metadata.height) || 1067);
  return { path, width, height };
}

/**
 * Best-effort rollback of a newly claimed object when the subsequent DB write fails.
 * Restores `committed: "false"` so the user can retry saving and orphan cleanup can
 * reclaim the file if they abandon the form.
 */
export async function releaseUploadedMedia(path: string | null | undefined) {
  if (!path || !parseMediaPath(path)) return;
  await releaseUploadRecord(path);
  try {
    await setObjectMeta(path, { committed: "false", claimToken: "" });
  } catch (e) {
    console.error("[media] could not release uncommitted media flag", path, e);
  }
}

/**
 * Atomically claim an uploaded media object, execute `writeFn`, and roll back the
 * `committed` flag if `writeFn` throws so failed saves never orphan uploads or block retries.
 */
export async function withUploadedMedia<T>(
  opts: {
    kind: MediaKind;
    mediaId: string;
    actor: Pick<User, "uid">;
    canOverrideOwner?: boolean;
  },
  writeFn: (media: CommittedMedia) => Promise<T>,
): Promise<T> {
  const claimed = await claimUploadedMedia(opts);
  try {
    return await writeFn(claimed);
  } catch (err) {
    await releaseUploadedMedia(claimed.path);
    throw err;
  }
}

export type CoverChange = "unchanged" | "changed" | "removed";

/**
 * Resolve the next `coverPath` for a content save action:
 * - `mediaId === undefined`: keep `previousPath` untouched.
 * - `mediaId === null`: clear the cover and delete `previousPath` after `writeFn` succeeds.
 * - `mediaId` string: atomically claim the new upload, run `writeFn`, undo the claim if
 *   `writeFn` throws, and delete `previousPath` only after `writeFn` succeeds.
 */
export async function withCoverUpdate<T>(
  opts: {
    kind: Exclude<MediaKind, "gallery-photo">;
    mediaId: string | null | undefined;
    previousPath: string | null | undefined;
    actor: Pick<User, "uid">;
    canOverrideOwner?: boolean;
  },
  writeFn: (resolved: { coverPath: string | null; change: CoverChange }) => Promise<T>,
): Promise<{ coverPath: string | null; change: CoverChange; result: T }> {
  const previous = opts.previousPath ?? null;
  let coverPath: string | null;
  let change: CoverChange;
  let previousToDelete: string | null = null;
  let newlyClaimedPath: string | null = null;

  if (opts.mediaId === undefined) {
    coverPath = previous;
    change = "unchanged";
  } else if (opts.mediaId === null) {
    coverPath = null;
    change = previous ? "removed" : "unchanged";
    previousToDelete = previous;
  } else {
    const claimed = await claimUploadedMedia({
      kind: opts.kind,
      mediaId: opts.mediaId,
      actor: opts.actor,
      canOverrideOwner: opts.canOverrideOwner,
    });
    coverPath = claimed.path;
    change = "changed";
    newlyClaimedPath = claimed.path;
    previousToDelete = previous && previous !== claimed.path ? previous : null;
  }

  let result: T;
  try {
    result = await writeFn({ coverPath, change });
  } catch (err) {
    if (newlyClaimedPath) await releaseUploadedMedia(newlyClaimedPath);
    throw err;
  }

  await dropMediaObject(previousToDelete);
  return { coverPath, change, result };
}

export type GalleryItemRef = { kind: "existing"; id: string } | { kind: "new"; mediaId: string };

/** Extract a stable browser-safe identifier for an already-stored gallery path. */
export function mediaRefIdOf(path: string): string {
  return parseMediaPath(path)?.id ?? path;
}

/**
 * Atomically reconcile an ordered list of stored + newly uploaded gallery images (capped at `maxItems`):
 * - `items === undefined`: preserves `previousPaths` untouched.
 * - `kind: "existing"` entries must match an existing path on the record (prevents path injection).
 * - `kind: "new"` entries are claimed via `claimUploadedMedia`; if any claim or `writeFn` throws,
 *   all newly claimed uploads are released so retries remain possible.
 * - Removed old paths are deleted only after `writeFn` succeeds.
 */
export async function withMediaGalleryUpdate<T>(
  opts: {
    kind: MediaKind;
    items: readonly GalleryItemRef[] | undefined;
    previousPaths: readonly string[] | undefined;
    maxItems: number;
    actor: Pick<User, "uid">;
    canOverrideOwner?: boolean;
  },
  writeFn: (resolved: { galleryPaths: string[] }) => Promise<T>,
): Promise<{ galleryPaths: string[]; result: T }> {
  const previous = [...(opts.previousPaths ?? [])];
  if (opts.items === undefined) {
    const result = await writeFn({ galleryPaths: previous });
    return { galleryPaths: previous, result };
  }

  const prevById = new Map<string, string>();
  for (const p of previous) {
    prevById.set(mediaRefIdOf(p), p);
  }

  const nextPaths: string[] = [];
  const seen = new Set<string>();
  const newlyClaimed: string[] = [];

  try {
    for (const item of opts.items.slice(0, opts.maxItems)) {
      if (item.kind === "existing") {
        const matched = prevById.get(item.id);
        if (matched && !seen.has(matched)) {
          seen.add(matched);
          nextPaths.push(matched);
        }
        continue;
      }
      const claimed = await claimUploadedMedia({
        kind: opts.kind,
        mediaId: item.mediaId,
        actor: opts.actor,
        canOverrideOwner: opts.canOverrideOwner,
      });
      newlyClaimed.push(claimed.path);
      if (!seen.has(claimed.path)) {
        seen.add(claimed.path);
        nextPaths.push(claimed.path);
      }
    }

    const result = await writeFn({ galleryPaths: nextPaths });
    const kept = new Set(nextPaths);
    await Promise.all(previous.filter((p) => !kept.has(p)).map((p) => dropMediaObject(p)));
    return { galleryPaths: nextPaths, result };
  } catch (err) {
    await Promise.all(newlyClaimed.map((p) => releaseUploadedMedia(p)));
    throw err;
  }
}

/** Best-effort delete for objects under `media/`; ignores legacy external fixture URLs. */
export async function dropMediaObject(path: string | null | undefined) {
  if (!path || (!parseMediaPath(path) && !parseCvPath(path))) return;
  try {
    await deleteObject(path);
    await forgetUploadRecord(path);
  } catch (e) {
    console.error("[media] could not delete object", path, e);
  }
}

/**
 * Verify an uploaded CV PDF belongs to the actor (or staff override) and is uncommitted,
 * then mark it committed atomically using the same claimToken guard as image uploads.
 */
export async function claimUploadedCv(opts: {
  cvId: string;
  actor: Pick<User, "uid">;
  canOverrideOwner?: boolean;
}): Promise<{ path: string }> {
  const path = cvPathOf(opts.cvId);
  const meta = await objectMeta(path);
  const expiredMsg = "That uploaded CV has expired. Please upload it again.";
  const inUseMsg = "That uploaded CV is already in use. Please upload a new one.";
  if (!meta) {
    throw new AppError("validation", "Uploaded CV not found", {
      fieldErrors: { cv: expiredMsg },
      userMessage: expiredMsg,
    });
  }
  const cvMismatch = "That file cannot be used as a CV. Please upload a PDF.";
  const ledger = await claimUploadRecord({
    path,
    kind: "person-cv",
    actorUid: opts.actor.uid,
    canOverrideOwner: opts.canOverrideOwner,
    messages: { mismatch: cvMismatch, inUse: inUseMsg, field: "cv" },
  });
  if (ledger === "claimed") {
    await setObjectMeta(path, { committed: "true" }, { baseMetadata: meta.metadata }).catch((e) =>
      console.warn("[media] could not mirror committed flag", path, e),
    );
    return { path };
  }
  // Legacy object (no ledger entry): fail closed on missing ownership metadata.
  if (meta.metadata.kind !== "person-cv") {
    throw new AppError("validation", "Uploaded CV kind mismatch", {
      fieldErrors: { cv: cvMismatch },
      userMessage: cvMismatch,
    });
  }
  if (meta.metadata.committed !== "false") {
    throw new AppError("validation", "Uploaded CV already committed", {
      fieldErrors: { cv: inUseMsg },
      userMessage: inUseMsg,
    });
  }
  if (!opts.canOverrideOwner && meta.metadata.uploadedBy !== opts.actor.uid) {
    throw new AppError("forbidden", "Uploaded CV belongs to another user");
  }
  const claimToken = randomBytes(12).toString("base64url");
  const claimed = await setObjectMeta(
    path,
    { committed: "true", claimToken },
    { ifMetagenerationMatch: meta.metageneration, baseMetadata: meta.metadata },
  );
  if (!claimed) {
    throw new AppError("validation", "Uploaded CV already committed", {
      fieldErrors: { cv: inUseMsg },
      userMessage: inUseMsg,
    });
  }
  const after = await objectMeta(path);
  if (after?.metadata.claimToken && after.metadata.claimToken !== claimToken) {
    throw new AppError("validation", "Uploaded CV already committed", {
      fieldErrors: { cv: inUseMsg },
      userMessage: inUseMsg,
    });
  }
  return { path };
}

export async function releaseUploadedCv(path: string | null | undefined) {
  if (!path || !parseCvPath(path)) return;
  await releaseUploadRecord(path);
  try {
    await setObjectMeta(path, { committed: "false", claimToken: "" });
  } catch (e) {
    console.error("[media] could not release uncommitted CV flag", path, e);
  }
}

/**
 * Resolve the next `cvPath` for a profile save action:
 * - `cvId === undefined`: keep `previousPath` untouched.
 * - `cvId === null`: clear the CV and delete `previousPath` after `writeFn` succeeds.
 * - `cvId` string: atomically claim the new PDF, run `writeFn`, undo claim on error,
 *   and delete `previousPath` only after `writeFn` succeeds.
 */
export async function withCvUpdate<T>(
  opts: {
    cvId: string | null | undefined;
    previousPath: string | null | undefined;
    actor: Pick<User, "uid">;
    canOverrideOwner?: boolean;
  },
  writeFn: (resolved: { cvPath: string | null; change: CoverChange }) => Promise<T>,
): Promise<{ cvPath: string | null; change: CoverChange; result: T }> {
  const previous = opts.previousPath ?? null;
  let cvPath: string | null;
  let change: CoverChange;
  let previousToDelete: string | null = null;
  let newlyClaimedPath: string | null = null;

  if (opts.cvId === undefined) {
    cvPath = previous;
    change = "unchanged";
  } else if (opts.cvId === null) {
    cvPath = null;
    change = previous ? "removed" : "unchanged";
    previousToDelete = previous;
  } else {
    const claimed = await claimUploadedCv({
      cvId: opts.cvId,
      actor: opts.actor,
      canOverrideOwner: opts.canOverrideOwner,
    });
    cvPath = claimed.path;
    change = "changed";
    newlyClaimedPath = claimed.path;
    previousToDelete = previous && previous !== claimed.path ? previous : null;
  }

  let result: T;
  try {
    result = await writeFn({ cvPath, change });
  } catch (err) {
    if (newlyClaimedPath) await releaseUploadedCv(newlyClaimedPath);
    throw err;
  }

  await dropMediaObject(previousToDelete);
  return { cvPath, change, result };
}
