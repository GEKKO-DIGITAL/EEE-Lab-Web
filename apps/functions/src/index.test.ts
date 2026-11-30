import { describe, expect, it } from "vitest";

/**
 * Loading the entry module registers every function with the SDK without
 * touching the network. Guards against a broken export list or a module
 * that throws at import time (which would fail the whole deploy).
 */
describe("functions entry", () => {
  it("exports every trigger and schedule", async () => {
    const mod = await import("./index");
    expect(Object.keys(mod).sort()).toEqual(
      [
        "cleanupInvitesDaily",
        "cleanupOrphanMediaDaily",
        "onAchievementWritten",
        "onAuthUserDeleted",
        "onEventWritten",
        "onNewsWritten",
        "onOpportunityWritten",
        "onPaperWritten",
        "onPersonWritten",
        "onProjectWritten",
        "onResearchAreaWritten",
        "purgeAuditLogsDaily",
        "purgeNotificationsDaily",
        "recomputeStatsHourly",
        "repairSearchIndexDaily",
        "transitionGraduatedStudentsDaily",
      ].sort(),
    );
  });
});
