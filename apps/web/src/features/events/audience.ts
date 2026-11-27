import type { Role } from "@eee/rbac";
import type { Event } from "@eee/schemas";

/** Students can't join alumni-only events and vice versa; staff can join anything. */
export function audienceAllows(audience: Event["audience"], role: Role): boolean {
  if (audience === "public" || audience === "members") return true;
  if (role !== "student" && role !== "alumni") return true;
  return (
    (audience === "students" && role === "student") || (audience === "alumni" && role === "alumni")
  );
}
