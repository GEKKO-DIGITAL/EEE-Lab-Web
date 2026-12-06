import { personSchema, personPublicSchema } from "@eee/schemas";
import { describe, expect, it } from "vitest";

import { ADVISORY_SEATS, buildMrslPeople, memberId, splitName } from "./build-members";
import { ALUMNI_ABROAD, RUNNING_MEMBERS } from "./roster";

const NOW = "2026-12-07T00:00:00.000Z";

describe("buildMrslPeople", () => {
  const emails = { "ashraful-mujahid": "Ashraful.Mujahid1@Gmail.com" };
  const people = buildMrslPeople(NOW, emails);

  it("builds supervisors, running students and alumni", () => {
    expect(people).toHaveLength(
      2 + RUNNING_MEMBERS.length + ALUMNI_ABROAD.length + ADVISORY_SEATS.length,
    );
    expect(people.filter((p) => p.type === "teacher")).toHaveLength(2);
  });

  it("produces schema-valid profiles with unique ids and slugs", () => {
    for (const p of people) personSchema.parse(p);
    expect(new Set(people.map((p) => p.id)).size).toBe(people.length);
    expect(new Set(people.map((p) => p.slug)).size).toBe(people.length);
  });

  it("lists nobody twice across running students and alumni", () => {
    const running = new Set(RUNNING_MEMBERS.map((m) => memberId(m.name)));
    for (const a of ALUMNI_ABROAD) expect(running.has(memberId(a.name))).toBe(false);
  });

  it("stores the email lower-cased for claiming, and never in the public projection", () => {
    const p = people.find((x) => x.id === memberId("Ashraful Mujahid"))!;
    expect(p.claimEmails).toEqual(["ashraful.mujahid1@gmail.com"]);
    expect(JSON.stringify(personPublicSchema.parse(p))).not.toContain("gmail");
  });

  it("never auto-graduates running students", () => {
    for (const p of people.filter((x) => x.type === "student")) expect(p.graduationYear).toBeNull();
  });
});

describe("splitName", () => {
  it("uses the last word as family name", () => {
    expect(splitName("Md. Abdullah Al Muntasir")).toEqual({
      firstName: "Md. Abdullah Al",
      lastName: "Muntasir",
    });
  });
});

describe("leadership", () => {
  const people = buildMrslPeople(NOW);

  it("lists both Joint Directors publicly under joint-director", () => {
    const jd = people.filter((p) => p.leadershipGroup === "joint-director");
    expect(jd.map((p) => p.fullName).sort()).toEqual(["Dr. Md. Zahid Hasan", "Md. Rasheduzzaman"]);
    expect(jd.every((p) => p.visibility === "public")).toBe(true);
  });

  it("creates the six Advisory Board seats in order, public only once a holder is named", () => {
    const board = people.filter((p) => p.leadershipGroup === "advisory");
    expect(board.map((p) => p.designation)).toEqual([
      "Vice-Chancellor",
      "Pro-Vice-Chancellor",
      "Treasurer",
      "Director, CRP",
      "Dean, Faculty of Science and Engineering",
      "Chairman, Dept. of EEE",
    ]);
    expect(board.every((p) => p.type === "staff")).toBe(true);
    const shown = board.filter((p) => p.visibility === "public").map((p) => p.fullName);
    expect(shown).toEqual([
      "Prof. Dr. Mohammad Ali Azadi",
      "Prof. Dr. Mohammad Hasmat Ali",
      "Prof. Dr. Muhammad Mahbubur Rahman",
      "Prof. Engr. Md. Razu Ahmed",
      "Engr. Sk. Md. Golam Mostafa",
    ]);
    // Seats with no confirmed holder stay hidden.
    expect(board.filter((p) => p.visibility === "hidden").map((p) => p.id)).toEqual([
      "mrsl-board-crp-director",
    ]);
    expect(board.map((p) => p.rank)).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe("Joint Director profiles", () => {
  it("carry the IIUC faculty-page links and qualifications", () => {
    const jd = buildMrslPeople("2026-01-01T00:00:00.000Z").filter(
      (p) => p.leadershipGroup === "joint-director",
    );
    expect(jd).toHaveLength(2);
    for (const p of jd) {
      expect(p.bio).toMatch(/^Qualifications:/);
      expect(p.links.scholar).toMatch(/^https:\/\/scholar\.google\.com\//);
      expect(p.links.orcid).toMatch(/^https:\/\/orcid\.org\/\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/);
    }
  });
});
