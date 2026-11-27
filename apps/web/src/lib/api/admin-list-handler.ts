import "server-only";

import type { z } from "zod";

import { can, type Permission } from "@eee/rbac";
import type { SessionUser } from "@eee/schemas";

import { createListHandler } from "@/lib/api/list-handler";
import { AppError } from "@/lib/errors/app-error";

/** Staff-only list route: requires a signed-in viewer holding `permission`. */
export function createAdminListHandler<S extends z.ZodTypeAny, T>(
  permission: Permission,
  schema: S,
  fetcher: (params: z.infer<S>, viewer: SessionUser) => Promise<T>,
) {
  return createListHandler(
    schema,
    async (params, viewer) => {
      if (!viewer) throw new AppError("unauthenticated");
      if (!can(viewer.role, permission)) throw new AppError("forbidden");
      return fetcher(params, viewer);
    },
    { cache: "none" },
  );
}
