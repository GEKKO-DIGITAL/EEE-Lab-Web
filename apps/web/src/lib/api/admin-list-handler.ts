import "server-only";

import type { z } from "zod";

import { can, type Permission } from "@eee/rbac";
import type { SessionUser } from "@eee/schemas";

import { createListHandler } from "@/lib/api/list-handler";
import { getCurrentUser, toSessionUser } from "@/lib/auth/session";
import { AppError } from "@/lib/errors/app-error";

/**
 * Staff-only list route. Re-validates the session against the DB on every call
 * (live role, `status === "active"`, and `sessionVersion`) so suspended, demoted, or
 * revoked admins lose access immediately rather than at JWT expiry.
 */
export function createAdminListHandler<S extends z.ZodTypeAny, T>(
  permission: Permission,
  schema: S,
  fetcher: (params: z.infer<S>, viewer: SessionUser) => Promise<T>,
) {
  return createListHandler(
    schema,
    async (params, viewer) => {
      if (!viewer) throw new AppError("unauthenticated");
      const user = await getCurrentUser();
      if (!user) throw new AppError("unauthenticated");
      if (user.status !== "active") throw new AppError("forbidden");
      if (!can(user.role, permission)) throw new AppError("forbidden");
      return fetcher(params, toSessionUser(user));
    },
    { cache: "none" },
  );
}
