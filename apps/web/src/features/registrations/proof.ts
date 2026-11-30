import "server-only";

import { randomUUID } from "node:crypto";

import { COLLECTIONS, PROOF_MAX_EDGE, type User } from "@eee/schemas";

import { getDb } from "@/lib/db";
import { checkProof, PROOF_EXTENSION, safeProofName, type ProofType } from "@/lib/domain/proof";
import { AppError, blocked } from "@/lib/errors/app-error";
import { processImage } from "@/lib/media/process-image";
import { deleteProof, putProof } from "@/lib/storage";

/**
 * Validate by content, compress images server-side to <= 2 MiB WebP (PDFs must
 * already be <= 2 MiB), store privately, and replace any earlier proof.
 */
export async function attachProof(user: User, fileName: string, bytes: Uint8Array) {
  const check = checkProof(bytes);
  if (!check.ok) {
    if (check.reason === "too-large") throw new AppError("too-large");
    throw blocked(
      check.reason === "empty"
        ? "That file is empty. Choose a photo or PDF of your student ID."
        : "Use a JPG, PNG, WebP or PDF file.",
      "validation",
    );
  }

  let storedBytes = bytes;
  let storedType: ProofType = check.type;
  if (check.type !== "application/pdf") {
    const processed = await processImage(bytes, { maxEdge: PROOF_MAX_EDGE });
    storedBytes = processed.bytes;
    storedType = processed.contentType;
  }

  const displayName = safeProofName(fileName, storedType);
  const path = `registration-proofs/${user.uid}/${randomUUID()}.${PROOF_EXTENSION[storedType]}`;
  await putProof(path, storedBytes, storedType);
  let previous: string | undefined;
  try {
    const db = await getDb();
    const users = db.collection<User & { id: string }>(COLLECTIONS.users);
    const now = db.now();
    previous = await db.transaction(async (tx) => {
      const fresh = await tx.get(users, user.uid);
      if (!fresh || fresh.status !== "pending") {
        throw new AppError("forbidden", "Registration is no longer pending");
      }
      const prev = fresh.proof?.path;
      tx.update(users, user.uid, {
        proof: {
          path,
          name: displayName,
          contentType: storedType,
          size: storedBytes.length,
          uploadedAt: now,
        },
        updatedAt: now,
      });
      return prev;
    });
  } catch (err) {
    await dropProofFile(path);
    throw err;
  }
  if (previous) await dropProofFile(previous);
  return { name: displayName };
}

/**
 * Best-effort delete of a stored proof file. Callers clear `users.proof` themselves,
 * inside the same transaction that decides the request, so the reference and the
 * file can never disagree.
 */
export async function dropProofFile(path: string | null | undefined) {
  if (!path) return;
  try {
    await deleteProof(path);
  } catch (e) {
    console.error("[registrations] could not delete proof file", e);
  }
}
