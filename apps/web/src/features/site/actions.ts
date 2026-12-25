"use server";

import { revalidatePath, revalidateTag } from "next/cache";

import { siteSettingsSchema } from "@eee/schemas";

import { writeAudit } from "@/features/audit/audit.repo";
import { requirePermission, requestMeta } from "@/lib/auth/guards";
import { safeAction } from "@/lib/errors/action-result";

import {
  CACHE_TAGS,
  computePublicStats,
  getSiteSettingsFresh,
  saveSettings,
  saveStats,
} from "./site.repo";

export async function saveSettingsAction(raw: unknown) {
  return safeAction("settings.save", async () => {
    const actor = await requirePermission("settings:edit");
    const input = siteSettingsSchema.omit({ updatedAt: true, updatedBy: true }).parse(raw);
    const before = await getSiteSettingsFresh();
    await saveSettings({ ...input, updatedAt: new Date().toISOString(), updatedBy: actor.uid });
    const changed = Object.keys(input).filter(
      (k) =>
        JSON.stringify((before as Record<string, unknown> | null)?.[k]) !==
        JSON.stringify((input as Record<string, unknown>)[k]),
    );
    await writeAudit({
      actor,
      action: "settings.update",
      targetType: "settings",
      targetId: "site",
      targetLabel: "Site settings",
      diff: { changed },
      ...(await requestMeta()),
    });
    revalidateTag(CACHE_TAGS.settings);
    revalidatePath("/");
    revalidatePath("/contact");
    revalidatePath("/resources");
    revalidatePath("/people/students");
    revalidatePath("/portal/admin/settings");
  });
}

/** Recount the public headline numbers from source collections (also runs hourly in Functions). */
export async function recomputeStatsAction() {
  return safeAction("stats.recompute", async () => {
    const actor = await requirePermission("settings:edit");
    const stats = await computePublicStats();
    await saveStats(stats);
    await writeAudit({
      actor,
      action: "settings.recompute-stats",
      targetType: "stats",
      targetId: "public",
      targetLabel: "Public stats",
      diff: { ...stats },
      ...(await requestMeta()),
    });
    revalidateTag(CACHE_TAGS.stats);
    revalidatePath("/");
    return stats;
  });
}
