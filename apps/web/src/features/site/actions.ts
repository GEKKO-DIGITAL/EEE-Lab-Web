"use server";

import { revalidatePath, revalidateTag } from "next/cache";

import { COLLECTIONS, siteSettingsSchema, type PublicStats } from "@eee/schemas";

import { writeAudit } from "@/features/audit/audit.repo";
import { requirePermission, requestMeta } from "@/lib/auth/guards";
import { getDb } from "@/lib/db";
import { safeAction } from "@/lib/errors/action-result";

import { CACHE_TAGS, getSiteSettings, saveSettings, saveStats } from "./site.repo";

export async function saveSettingsAction(raw: unknown) {
  return safeAction("settings.save", async () => {
    const actor = await requirePermission("settings:edit");
    const input = siteSettingsSchema.omit({ updatedAt: true, updatedBy: true }).parse(raw);
    const before = await getSiteSettings();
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
    revalidatePath("/", "layout");
  });
}

/** Recount the public headline numbers from source collections (also runs hourly in Functions). */
export async function recomputeStatsAction() {
  return safeAction("stats.recompute", async () => {
    const actor = await requirePermission("settings:edit");
    const db = await getDb();
    const count = (name: string, where: Array<readonly [string, "==", unknown]> = []) =>
      db.collection<{ id: string }>(name).count({ where: [...where] });
    const [students, alumni, teachers, papers, events, projects, researchAreas] = await Promise.all(
      [
        count(COLLECTIONS.people, [
          ["type", "==", "student"],
          ["visibility", "==", "public"],
        ]),
        count(COLLECTIONS.people, [
          ["type", "==", "alumni"],
          ["visibility", "==", "public"],
        ]),
        count(COLLECTIONS.people, [
          ["type", "==", "teacher"],
          ["visibility", "==", "public"],
        ]),
        count(COLLECTIONS.papers, [["status", "==", "published"]]),
        count(COLLECTIONS.events, [["status", "==", "published"]]),
        count(COLLECTIONS.projects, [["status", "==", "published"]]),
        count(COLLECTIONS.researchAreas, [["active", "==", true]]),
      ],
    );
    const stats: PublicStats = {
      students,
      alumni,
      teachers,
      papers,
      events,
      projects,
      researchAreas,
      updatedAt: new Date().toISOString(),
    };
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
