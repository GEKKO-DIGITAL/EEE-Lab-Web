import "server-only";

import { headers } from "next/headers";

import { atLeast, can, type Permission, type Role } from "@eee/rbac";
import { isNotificationRole, type NotificationRole, type User } from "@eee/schemas";

import { AppError } from "@/lib/errors/app-error";

import { getCurrentUser } from "./session";

/** Signed in, not suspended. Pending users pass (callers decide). */
export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) throw new AppError("unauthenticated");
  if (user.status === "suspended") throw new AppError("suspended");
  return user;
}

/** Signed in and approved (any member role or higher). */
export async function requireMember(): Promise<User> {
  const user = await requireUser();
  if (user.role === "pending" || user.status !== "active") throw new AppError("pending-approval");
  return user;
}

/** Strictly Student, Alumni, or Teacher — Admin/Staff roles are excluded from notifications. */
export async function requireNotificationUser(): Promise<User & { role: NotificationRole }> {
  const user = await requireMember();
  if (!isNotificationRole(user.role)) throw new AppError("forbidden");
  return user as User & { role: NotificationRole };
}

export async function requireRole(min: Role): Promise<User> {
  const user = await requireMember();
  if (!atLeast(user.role, min)) throw new AppError("forbidden");
  return user;
}

export async function requirePermission(permission: Permission): Promise<User> {
  const user = await requireMember();
  if (!can(user.role, permission)) throw new AppError("forbidden");
  return user;
}

export function assertPermission(user: User, permission: Permission) {
  if (!can(user.role, permission)) throw new AppError("forbidden");
}

/** Request metadata for audit logs. */
export async function requestMeta() {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for");
  return {
    ip: forwarded?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? null,
    userAgent: h.get("user-agent")?.slice(0, 300) ?? null,
  };
}
