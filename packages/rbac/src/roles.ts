/**
 * Roles are ordered by privilege level. `pending` is a user who signed up but
 * has not been approved yet; it has no portal access beyond the pending screen.
 */
export const ROLES = [
  "pending",
  "student",
  "alumni",
  "teacher",
  "admin",
  "superadmin",
  "masteradmin",
] as const;

export type Role = (typeof ROLES)[number];

/** Roles an approved member can hold (what an admin assigns). */
export const MEMBER_ROLES = ["student", "alumni", "teacher"] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];

/**
 * Product roles for this release: student, alumni, admin (+ pending for signup).
 * `teacher`, `superadmin` and `masteradmin` stay in the type system / ladder (existing
 * data, bootstrap CLI, and dormant features) but cannot be assigned or demoed.
 * Uncomment them here (and remove matching DISABLED_ROUTE_PREFIXES) to bring them back.
 */
export const ENABLED_MEMBER_ROLES = ["student", "alumni"] as const;
export const ENABLED_ROLES: readonly Role[] = [
  "pending",
  "student",
  "alumni",
  // "teacher",
  "admin",
  // "superadmin",
  // "masteradmin",
];

/** Roles with access to the admin area. */
export const STAFF_ROLES = ["admin", "superadmin", "masteradmin"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const ROLE_LEVEL: Record<Role, number> = {
  pending: 0,
  student: 10,
  alumni: 10,
  teacher: 20,
  admin: 30,
  superadmin: 40,
  masteradmin: 50,
};

export const ROLE_LABEL: Record<Role, string> = {
  pending: "Pending approval",
  student: "Student",
  alumni: "Alumni",
  teacher: "Teacher",
  admin: "Admin",
  superadmin: "Super admin",
  masteradmin: "Master admin",
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export function levelOf(role: Role | null | undefined): number {
  return role ? ROLE_LEVEL[role] : -1;
}

/** True when `role` is at least as privileged as `min`. */
export function atLeast(role: Role | null | undefined, min: Role): boolean {
  return levelOf(role) >= ROLE_LEVEL[min];
}

export function isStaff(role: Role | null | undefined): role is StaffRole {
  return atLeast(role, "admin");
}

export function isMember(role: Role | null | undefined): boolean {
  return atLeast(role, "student");
}

/**
 * Which roles may `actor` assign to someone else?
 * - admin: enabled member roles + `admin` (no separate superadmin in this release)
 * - superadmin / masteradmin: kept for dormant elevated accounts (bootstrap / legacy)
 */
export function assignableRoles(actor: Role): Role[] {
  switch (actor) {
    case "admin":
      return [...ENABLED_MEMBER_ROLES, "admin"];
    case "superadmin":
      // Dormant role: same surface as admin for this release.
      return [...ENABLED_MEMBER_ROLES, "admin"];
    case "masteradmin":
      // Dormant role: bootstrap / ops only. Do not re-enable `superadmin` in product UI.
      return [...ENABLED_MEMBER_ROLES, "admin" /*, "superadmin" */];
    default:
      return [];
  }
}

/** An actor may act on a target only if strictly more privileged (or masteradmin on masteradmin). */
export function outranks(actor: Role, target: Role): boolean {
  if (actor === "masteradmin") return true;
  return ROLE_LEVEL[actor] > ROLE_LEVEL[target];
}
