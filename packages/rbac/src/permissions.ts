import { atLeast, type Role } from "./roles";

/**
 * Fine-grained permissions. Server actions check these; the UI uses them to
 * hide what the user cannot do. Naming: `<resource>:<verb>`.
 */
export const PERMISSIONS = [
  // Profile & directory
  "profile:edit-own",
  "directory:view-members",
  "directory:view-private-contact",
  "people:create",
  "people:edit",
  "people:delete",
  "people:import",

  // Papers
  "papers:create",
  "papers:edit-own",
  "papers:edit-any",
  "papers:publish",
  "papers:delete",

  // Events
  "events:register",
  "events:create",
  "events:edit-own",
  "events:edit-any",
  "events:publish",
  "events:delete",
  "events:view-registrations",

  // News
  "news:view-students",
  "news:view-alumni",
  "news:view-members",
  "news:draft",
  "news:publish",
  "news:delete",

  // Research areas
  "research:edit-own",
  "research:manage",

  // Projects & theses
  "projects:submit",
  "projects:review",
  "projects:publish",
  "projects:delete",

  // Achievements & gallery
  "achievements:manage",
  "gallery:manage",

  // Opportunities
  "opportunities:apply",
  "opportunities:post",
  "opportunities:moderate",

  // Inbox
  "inbox:view",
  "inbox:handle",

  // Registrations & accounts
  "registrations:review",
  "accounts:view",
  "accounts:suspend",
  "accounts:assign-member-role",
  "accounts:grant-admin",
  "accounts:grant-superadmin",
  "accounts:revoke-sessions",
  "invites:create",

  // Site
  "settings:edit",
  "audit:view",
  "data:export",
  "data:hard-delete",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

/** Minimum role required for each permission. Member roles branch where needed. */
const MIN_ROLE: Record<Permission, Role> = {
  "profile:edit-own": "student",
  "directory:view-members": "student",
  "directory:view-private-contact": "admin",
  "people:create": "admin",
  "people:edit": "admin",
  "people:delete": "admin",
  // Was superadmin; admin covers ops with only three product roles.
  "people:import": "admin",

  // teacher-min kept so dormant teacher accounts still work; admin inherits via ladder.
  "papers:create": "teacher",
  "papers:edit-own": "teacher",
  "papers:edit-any": "admin",
  "papers:publish": "teacher",
  "papers:delete": "admin",

  "events:register": "student",
  "events:create": "teacher",
  "events:edit-own": "teacher",
  "events:edit-any": "admin",
  "events:publish": "teacher",
  "events:delete": "admin",
  "events:view-registrations": "teacher",

  "news:view-students": "student",
  "news:view-alumni": "alumni",
  "news:view-members": "student",
  "news:draft": "teacher",
  "news:publish": "admin",
  "news:delete": "admin",

  "research:edit-own": "teacher",
  "research:manage": "admin",

  "projects:submit": "student",
  "projects:review": "teacher",
  "projects:publish": "teacher",
  "projects:delete": "admin",

  "achievements:manage": "admin",
  "gallery:manage": "admin",

  "opportunities:apply": "student",
  "opportunities:post": "alumni",
  "opportunities:moderate": "admin",

  "inbox:view": "admin",
  "inbox:handle": "admin",

  "registrations:review": "admin",
  "accounts:view": "admin",
  "accounts:suspend": "admin",
  "accounts:assign-member-role": "admin",
  "accounts:grant-admin": "admin",
  // Dormant elevated capabilities (masteradmin-only features are route-disabled).
  "accounts:grant-superadmin": "masteradmin",
  "accounts:revoke-sessions": "admin",
  "invites:create": "admin",

  "settings:edit": "admin",
  "audit:view": "admin",
  "data:export": "admin",
  "data:hard-delete": "masteradmin",
};

/**
 * Exceptions to the pure level ladder: student and alumni share a level, but
 * a few permissions differ between them.
 */
const ROLE_OVERRIDES: Partial<Record<Role, Partial<Record<Permission, boolean>>>> = {
  student: {
    "news:view-alumni": false,
    "opportunities:post": false,
  },
  alumni: {
    "news:view-students": false,
    "projects:submit": false,
    "news:view-alumni": true,
    "opportunities:post": true,
  },
  teacher: {
    "opportunities:post": true,
    "news:view-students": true,
    "news:view-alumni": true,
  },
};

export function can(role: Role | null | undefined, permission: Permission): boolean {
  if (!role) return false;
  const override = ROLE_OVERRIDES[role]?.[permission];
  if (override !== undefined) return override;
  return atLeast(role, MIN_ROLE[permission]);
}

export function canAll(role: Role | null | undefined, permissions: Permission[]): boolean {
  return permissions.every((p) => can(role, p));
}

export function canAny(role: Role | null | undefined, permissions: Permission[]): boolean {
  return permissions.some((p) => can(role, p));
}

/** All permissions a role holds; handy for debugging and the Roles admin page. */
export function permissionsOf(role: Role): Permission[] {
  return PERMISSIONS.filter((p) => can(role, p));
}
