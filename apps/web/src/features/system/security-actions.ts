"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { blockIpInput } from "@eee/schemas";

import { requirePermission } from "@/lib/auth/guards";
import { safeAction } from "@/lib/errors/action-result";
import { AppError } from "@/lib/errors/app-error";
import { blockIpAddress, unblockIpAddress } from "@/lib/security/ip-blocklist";
import { extractClientIp, normalizeIpAddress } from "@/lib/security/bot-guard";

const PAGE = "/portal/admin/system";

export async function blockIpAction(input: unknown) {
  return safeAction("security.ip.block", async () => {
    const actor = await requirePermission("data:export");
    const parsed = blockIpInput.parse(input);
    // Guard against an admin locking themselves out.
    const { headers } = await import("next/headers");
    if (extractClientIp(await headers()) === normalizeIpAddress(parsed.ip)) {
      throw new AppError("validation", "You can't block your own IP address", {
        fieldErrors: { ip: "This is your current IP address." },
      });
    }
    const doc = await blockIpAddress(actor, parsed);
    revalidatePath(PAGE);
    return { id: doc.id };
  });
}

export async function unblockIpAction(id: unknown) {
  return safeAction("security.ip.unblock", async () => {
    const actor = await requirePermission("data:export");
    await unblockIpAddress(
      actor,
      z
        .string()
        .regex(/^[a-f0-9]{16,64}$/)
        .parse(id),
    );
    revalidatePath(PAGE);
  });
}
