import "server-only";

import { randomUUID } from "node:crypto";

import { PROOF_MAX_EDGE, type User } from "@eee/schemas";

import { updateUser } from "@/features/auth/users.repo";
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
  const previous = user.proof?.path;
  await updateUser(user.uid, {
    proof: {
      path,
      name: displayName,
      contentType: storedType,
      size: storedBytes.length,
      uploadedAt: new Date().toISOString(),
    },
  });
  if (previous) await dropProofFile(previous);
  return { name: displayName };
}

/** Remove the stored file and the reference once a request has been decided. */
export async function clearProof(user: Pick<User, "uid" | "proof">) {
  if (!user.proof) return;
  await dropProofFile(user.proof.path);
  await updateUser(user.uid, { proof: null });
}

async function dropProofFile(path: string) {
  try {
    await deleteProof(path);
  } catch (e) {
    console.error("[registrations] could not delete proof file", e);
  }
}
