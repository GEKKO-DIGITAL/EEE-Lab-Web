// @vitest-environment node
import { describe, expect, it } from "vitest";

import { generateDataset } from "./generate";

describe("fixture dataset", () => {
  const d = generateDataset(7);

  it("is deterministic for a given seed", () => {
    const again = generateDataset(7);
    expect(again.people.map((p) => p.id)).toEqual(d.people.map((p) => p.id));
    expect(again.papers[0]?.title).toBe(d.papers[0]?.title);
  });

  it("has unique ids, slugs and student ids", () => {
    const ids = d.people.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    const slugs = d.people.map((p) => p.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    const sids = d.people.map((p) => p.studentIdNorm).filter(Boolean);
    expect(new Set(sids).size).toBe(sids.length);
  });

  it("never produces identical first and last names", () => {
    expect(d.people.some((p) => p.firstName === p.lastName)).toBe(false);
  });

  it("keeps search tokens and lowercase projections consistent", () => {
    for (const p of d.people.slice(0, 50)) {
      expect(p.fullNameLower).toBe(p.fullName.toLowerCase());
      expect(p.searchTokens).toContain(p.firstNameLower.slice(0, 3));
      expect(p.searchTokens.length).toBeLessThanOrEqual(120);
    }
  });

  it("references only existing people and research areas", () => {
    const people = new Set(d.people.map((p) => p.id));
    const areas = new Set(d.researchAreas.map((a) => a.id));
    for (const paper of d.papers) {
      for (const id of paper.authorIds) expect(people.has(id)).toBe(true);
      for (const id of paper.researchAreaIds) expect(areas.has(id)).toBe(true);
    }
    for (const project of d.projects) {
      if (project.supervisorId) expect(people.has(project.supervisorId)).toBe(true);
      for (const id of project.studentIds) expect(people.has(id)).toBe(true);
    }
  });

  it("ships one demo user per role plus pending applicants", () => {
    const roles = new Set(d.users.map((u) => u.role));
    for (const r of [
      "student",
      "alumni",
      "teacher",
      "admin",
      "superadmin",
      "masteradmin",
      "pending",
    ])
      expect(roles.has(r as never)).toBe(true);
    expect(d.users.filter((u) => u.status === "pending").length).toBeGreaterThan(3);
  });

  it("assigns expected graduation years to student fixtures and pending applicants", () => {
    // Real MRSL roster students (id prefix `mrsl-`) intentionally have no graduation year.
    const students = d.people.filter((p) => p.type === "student" && !p.id.startsWith("mrsl-"));
    expect(students.every((s) => s.graduationYear === Number(s.batch) + 4)).toBe(true);
    const pending = d.users.filter((u) => u.status === "pending");
    expect(pending.every((u) => u.requestedGraduationYear === Number(u.requestedBatch) + 4)).toBe(
      true,
    );
  });
});
