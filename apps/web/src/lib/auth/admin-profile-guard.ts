import { isStaff, outranks, type Role } from "@eee/rbac";

/**
 * Whether `actor` may edit, delete, or view private contact of a `people` profile
 * linked to `owner`. Peer or higher-ranked administrators cannot modify each other's
 * profiles (Admin A cannot touch Admin B's profile, and vice versa), while every admin
 * retains full access to their own profile and non-admin/lower-ranked profiles.
 */
export function canManageLinkedPerson(
  actor: { uid: string; role: Role },
  owner: { uid: string; role: Role } | null,
): boolean {
  if (!owner || owner.uid === actor.uid) return true;
  if (isStaff(owner.role) && (owner.role === actor.role || !outranks(actor.role, owner.role))) {
    return false;
  }
  return true;
}
