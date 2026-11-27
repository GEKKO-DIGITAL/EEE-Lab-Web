import "server-only";

import { normalizeId } from "@eee/search";
import type { User } from "@eee/schemas";

import { listPendingUsers, toAccountRow, type AccountRow } from "@/features/auth/users.repo";
import { getPersonByStudentId } from "@/features/people/people.repo";
import type { PickedPerson } from "@/components/shared/person-picker";

export type RegistrationRow = AccountRow & { suggested: PickedPerson | null };

/** Exact student-ID match in the directory, if any (unlinked profiles only). */
async function suggestFor(user: Pick<User, "requestedStudentId">): Promise<PickedPerson | null> {
  if (!user.requestedStudentId) return null;
  const p = await getPersonByStudentId(normalizeId(user.requestedStudentId));
  if (!p || p.userUid) return null;
  return {
    id: p.id,
    name: p.fullName,
    sub: [p.studentId, p.batch ? `Batch ${p.batch}` : null].filter(Boolean).join(" · "),
  };
}

export async function listRegistrations(params: { limit: number; cursor?: string | null }) {
  const page = await listPendingUsers(params);
  const items: RegistrationRow[] = await Promise.all(
    page.items.map(async (u) => ({ ...toAccountRow(u), suggested: await suggestFor(u) })),
  );
  return { ...page, items };
}
