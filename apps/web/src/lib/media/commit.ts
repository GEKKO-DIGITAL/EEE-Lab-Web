import "server-only";

import { randomBytes } from "node:crypto";

import type { MediaKind, User } from "@eee/schemas";

import { AppError } from "@/lib/errors/app-error";
import {
  deleteObject,
  mediaPathOf,
  objectMeta,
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
  // Unguessable mediaId is the capability token; allow claim when Storage omitted uploadedBy.
  if (
    !opts.canOverrideOwner &&
    meta.metadata.uploadedBy &&
    meta.metadata.uploadedBy !== opts.actor.uid
  ) {
    throw new AppError("forbidden", "Uploaded image belongs to another user");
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

/** Best-effort delete for objects under `media/`; ignores legacy external fixture URLs. */
export async function dropMediaObject(path: string | null | undefined) {
  if (!path || !parseMediaPath(path)) return;
  try {
    await deleteObject(path);
  } catch (e) {
    console.error("[media] could not delete object", path, e);
  }
}
