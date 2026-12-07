// @vitest-environment node
import { describe, expect, it } from "vitest";

import { siteSettingsSchema } from "@eee/schemas";

import { buildLabDataset } from "./lab-dataset";

describe("lab starting data", () => {
  const d = buildLabDataset({ now: "2026-12-01T00:00:00.000Z" });

  it("holds only real lab people, with no sample content", () => {
    expect(d.people.length).toBeGreaterThan(0);
    expect(d.people.every((p) => p.id.startsWith("mrsl-"))).toBe(true);
    for (const list of [d.papers, d.news, d.events, d.projects, d.achievements, d.albums])
      expect(list).toEqual([]);
    expect(d.researchAreas).toEqual([]);
  });

  it("creates no sign-in accounts unless local accounts are asked for", () => {
    expect(d.users).toEqual([]);
    const local = buildLabDataset({ localAccounts: true }).users;
    expect(local.map((u) => u.role).sort()).toEqual([
      "admin",
      "alumni",
      "masteradmin",
      "student",
      "superadmin",
    ]);
    expect(local.every((u) => u.personId === null)).toBe(true);
  });

  it("counts only public profiles in the stats", () => {
    const publicStudents = d.people.filter(
      (p) => p.type === "student" && p.visibility === "public",
    ).length;
    expect(d.stats.students).toBe(publicStudents);
  });

  it("ships valid site settings", () => {
    expect(siteSettingsSchema.safeParse(d.settings).success).toBe(true);
  });
});
