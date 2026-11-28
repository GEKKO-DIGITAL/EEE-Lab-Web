import "server-only";

import { randomUUID } from "node:crypto";

import type { User } from "@eee/schemas";

import { updateUser } from "@/features/auth/users.repo";
import { AppError, blocked } from "@/lib/errors/app-error";
import { checkProof, PROOF_EXTENSION, safeProofName } from "@/lib/domain/proof";
import { deleteProof, putProof } from "@/lib/storage";

/** Validate by content, store privately, and replace any earlier proof. */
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
  const path = `registration-proofs/${user.uid}/${randomUUID()}.${PROOF_EXTENSION[check.type]}`;
  await putProof(path, bytes, check.type);
  const previous = user.proof?.path;
  await updateUser(user.uid, {
    proof: {
      path,
      name: safeProofName(fileName, check.type),
      contentType: check.type,
      size: bytes.length,
      uploadedAt: new Date().toISOString(),
    },
  });
  if (previous) await dropProofFile(previous);
  return { name: safeProofName(fileName, check.type) };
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
