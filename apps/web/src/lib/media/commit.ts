import "server-only";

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
 */
export async function claimUploadedMedia(opts: {
  kind: MediaKind;
  mediaId: string;
  actor: Pick<User, "uid">;
  canOverrideOwner?: boolean;
}): Promise<CommittedMedia> {
  const path = mediaPathOf(opts.kind, opts.mediaId);
  const meta = await objectMeta(path);
  if (!meta) {
    throw new AppError("validation", "Uploaded image not found", {
      fieldErrors: { cover: "That uploaded image has expired. Please upload it again." },
    });
  }
  if (meta.metadata.kind !== opts.kind) {
    throw new AppError("validation", "Uploaded image kind mismatch", {
      fieldErrors: { cover: "That image cannot be used here. Please upload a new one." },
    });
  }
  if (meta.metadata.committed !== "false") {
    throw new AppError("validation", "Uploaded image already committed", {
      fieldErrors: { cover: "That uploaded image is already in use. Please upload a new one." },
    });
  }
  if (!opts.canOverrideOwner && meta.metadata.uploadedBy !== opts.actor.uid) {
    throw new AppError("forbidden", "Uploaded image belongs to another user");
  }
  await setObjectMeta(path, { committed: "true" });
  const width = Math.max(1, Number(meta.metadata.width) || 1600);
  const height = Math.max(1, Number(meta.metadata.height) || 1067);
  return { path, width, height };
}

/**
 * Resolve the next `coverPath` for a content save action:
 * - `mediaId === undefined`: keep `previousPath` untouched.
 * - `mediaId === null`: clear the cover and return `previousToDelete` for post-write cleanup.
 * - `mediaId` string: claim the new upload and return `previousToDelete` for post-write cleanup.
 *
 * Callers MUST invoke `dropMediaObject(previousToDelete)` only AFTER the DB write succeeds
 * so a failed write never orphans a live document's previous cover.
 */
export async function resolveCoverUpdate(opts: {
  kind: Exclude<MediaKind, "gallery-photo">;
  mediaId: string | null | undefined;
  previousPath: string | null | undefined;
  actor: Pick<User, "uid">;
  canOverrideOwner?: boolean;
}): Promise<{
  coverPath: string | null;
  change: "unchanged" | "changed" | "removed";
  previousToDelete: string | null;
}> {
  const previous = opts.previousPath ?? null;
  if (opts.mediaId === undefined) {
    return { coverPath: previous, change: "unchanged", previousToDelete: null };
  }
  if (opts.mediaId === null) {
    return {
      coverPath: null,
      change: previous ? "removed" : "unchanged",
      previousToDelete: previous,
    };
  }
  const claimed = await claimUploadedMedia({
    kind: opts.kind,
    mediaId: opts.mediaId,
    actor: opts.actor,
    canOverrideOwner: opts.canOverrideOwner,
  });
  return {
    coverPath: claimed.path,
    change: "changed",
    previousToDelete: previous && previous !== claimed.path ? previous : null,
  };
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
