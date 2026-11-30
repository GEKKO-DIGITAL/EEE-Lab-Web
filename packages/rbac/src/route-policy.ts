import { atLeast, MEMBER_ROLES, type Role } from "./roles";

export type RoutePolicy = {
  /** Path prefix (matched with startsWith after normalising trailing slashes). */
  prefix: string;
  /** Minimum role. `pending` means any signed-in account. */
  min: Role;
  /** Optional explicit allow list; when present `min` is ignored. */
  roles?: Role[];
};

/**
 * Ordered most-specific-first. The first matching prefix wins.
 * Used by Next.js middleware (cheap JWT check) and mirrored in server guards.
 */
export const ROUTE_POLICIES: RoutePolicy[] = [
  { prefix: "/portal/admin/system", min: "masteradmin" },
  { prefix: "/portal/admin/settings", min: "superadmin" },
  { prefix: "/portal/admin/accounts", min: "admin" },
  { prefix: "/portal/admin/invites", min: "superadmin" },
  { prefix: "/portal/admin/research-areas", min: "superadmin" },
  { prefix: "/portal/admin", min: "admin" },
  { prefix: "/portal/teach", min: "teacher" },
  { prefix: "/portal/notifications", min: "student", roles: [...MEMBER_ROLES] },
  { prefix: "/portal/pending", min: "pending" },
  { prefix: "/portal", min: "student" },
  { prefix: "/api/registration", min: "pending" },
  { prefix: "/api/uploads", min: "student" },
  { prefix: "/api/admin", min: "admin" },
  { prefix: "/api/portal/notifications", min: "student", roles: [...MEMBER_ROLES] },
  { prefix: "/api/portal", min: "student" },
];

function normalise(pathname: string) {
  if (pathname.length > 1 && pathname.endsWith("/")) return pathname.slice(0, -1);
  return pathname;
}

export function findRoutePolicy(pathname: string): RoutePolicy | undefined {
  const p = normalise(pathname);
  return ROUTE_POLICIES.find((policy) => p === policy.prefix || p.startsWith(policy.prefix + "/"));
}

export type RouteDecision = "public" | "allow" | "sign-in" | "pending" | "forbidden";

/**
 * Decide what to do with a request given the signed-in role (null = anonymous).
 * - public: no policy matches
 * - allow: policy satisfied
 * - sign-in: anonymous hitting a protected route
 * - pending: signed in but not yet approved, hitting a member route
 * - forbidden: approved but insufficient privilege
 */
export function decideRoute(pathname: string, role: Role | null): RouteDecision {
  const policy = findRoutePolicy(pathname);
  if (!policy) return "public";
  if (!role) return "sign-in";
  if (policy.roles) {
    if (policy.roles.includes(role)) return "allow";
    return role === "pending" ? "pending" : "forbidden";
  }
  if (atLeast(role, policy.min)) return "allow";
  if (role === "pending") return "pending";
  return "forbidden";
}

/** Where a signed-in user lands after authentication. */
export function homeFor(role: Role): string {
  switch (role) {
    case "pending":
      return "/portal/pending";
    case "admin":
    case "superadmin":
    case "masteradmin":
      return "/portal/admin";
    default:
      return "/portal";
  }
}
