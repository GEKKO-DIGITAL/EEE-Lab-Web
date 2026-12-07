import "server-only";

import { normalizeId } from "@eee/search";
import type { RegistrationProof, User } from "@eee/schemas";

import { listPendingUsers, toAccountRow, type AccountRow } from "@/features/auth/users.repo";
import { getPersonByClaimEmail, getPersonByStudentId } from "@/features/people/people.repo";
import type { PickedPerson } from "@/components/shared/person-picker";

/** What the reviewer may see about an uploaded proof (never the storage path). */
export type RegistrationProofInfo = Pick<
  RegistrationProof,
  "name" | "contentType" | "size" | "uploadedAt"
>;

export type RegistrationRow = AccountRow & {
  suggested: PickedPerson | null;
  /** The student ID matches a directory profile that already belongs to another account. */
  idTaken: boolean;
  proof: RegistrationProofInfo | null;
};

/** Exact student-ID match in the directory, if any (unlinked profiles only). */
async function suggestFor(
  user: Pick<User, "requestedStudentId" | "email" | "emailVerified">,
): Promise<{ suggested: PickedPerson | null; idTaken: boolean }> {
  // A verified email that a profile lists for claiming is the strongest signal (lab roster).
  const byEmail = user.emailVerified ? await getPersonByClaimEmail(user.email) : null;
  const p =
    byEmail ??
    (user.requestedStudentId
      ? await getPersonByStudentId(normalizeId(user.requestedStudentId))
      : null);
  if (!p) return { suggested: null, idTaken: false };
  if (p.userUid) return { suggested: null, idTaken: true };
  return {
    idTaken: false,
    suggested: {
      id: p.id,
      name: p.fullName,
      sub: [p.studentId, p.batch ? `Batch ${p.batch}` : null].filter(Boolean).join(" · "),
    },
  };
}

export async function listRegistrations(params: { limit: number; cursor?: string | null }) {
  const page = await listPendingUsers(params);
  const items: RegistrationRow[] = await Promise.all(
    page.items.map(async (u) => ({
      ...toAccountRow(u),
      ...(await suggestFor(u)),
      proof: u.proof
        ? {
            name: u.proof.name,
            contentType: u.proof.contentType,
            size: u.proof.size,
            uploadedAt: u.proof.uploadedAt,
          }
        : null,
    })),
  );
  return { ...page, items };
}
