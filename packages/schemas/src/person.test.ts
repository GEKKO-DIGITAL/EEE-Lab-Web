import { describe, expect, it } from "vitest";

import {
  ADVISORY_BOARD_ROLES,
  advisorySeatOf,
  computePositionRank,
  LAB_ROLE_LABEL,
  LAB_ROLE_TIERS,
  labRole,
  matchAdvisoryBoardRole,
  personAdminInput,
  personSchema,
  personSelfUpdateInput,
} from "./person";

describe("labRole", () => {
  it("matches the 7 official Research Management and Coordination roles (without supervisor)", () => {
    expect(labRole.safeParse("supervisor").success).toBe(false);
    const coordination = LAB_ROLE_TIERS.find((t) => t.key === "coordination");
    expect(coordination?.roles).toHaveLength(7);
    expect(LAB_ROLE_LABEL["chief-research-coordinator"]).toBe("Chief Research Coordinator");
  });
});

describe("person contact fields", () => {
  it("defaults contactEmails and contactPhones to empty arrays", () => {
    const parsed = personSchema.parse({
      id: "person-test-1",
      slug: "test-person",
      type: "teacher",
      firstName: "Ada",
      lastName: "Lovelace",
      fullName: "Ada Lovelace",
      firstNameLower: "ada",
      lastNameLower: "lovelace",
      fullNameLower: "ada lovelace",
      sortName: "lovelace ada",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });
    expect(parsed.contactEmails).toEqual([]);
    expect(parsed.contactPhones).toEqual([]);
  });

  it("accepts up to 3 emails and phones on admin and self inputs", () => {
    const emails = ["a@x.com", "b@x.com", "c@x.com"];
    const phones = ["+8801712345678", "+8801811223344", "+8801911223344"];
    expect(
      personAdminInput.safeParse({
        type: "teacher",
        firstName: "Ada",
        lastName: "Lovelace",
        studentId: "",
        contactEmails: emails,
        contactPhones: phones,
        labRole: "faculty-research-member",
      }).success,
    ).toBe(true);
    expect(
      personSelfUpdateInput.safeParse({
        contactEmails: emails,
        contactPhones: phones,
      }).success,
    ).toBe(true);
    expect(
      personSelfUpdateInput.safeParse({
        contactEmails: [...emails, "d@x.com"],
      }).success,
    ).toBe(false);
    expect(
      personSelfUpdateInput.safeParse({
        contactPhones: [...phones, "+8801111111111"],
      }).success,
    ).toBe(false);
  });
});

describe("Advisory Board seats and expanded profile text limits", () => {
  it("lists all six MRSL Advisory Board seats and distinguishes Chairman from Member", () => {
    expect(ADVISORY_BOARD_ROLES).toHaveLength(6);
    expect(advisorySeatOf("Honorable Vice-Chancellor")).toBe("Chairman");
    expect(advisorySeatOf("Vice-Chancellor", 1)).toBe("Chairman");
    expect(advisorySeatOf("Pro Vice-Chancellor", 0)).toBe("Member");
    expect(advisorySeatOf("Honorable Pro-Vice-Chancellor")).toBe("Member");
    expect(advisorySeatOf("Dean, Faculty of Science and Engineering", 0)).toBe("Member");
    expect(advisorySeatOf("Chairman, Dept. of Electrical & Electronic Engineering", 0)).toBe(
      "Member",
    );
    expect(matchAdvisoryBoardRole("Dean, Faculty of Science and Engineering")?.rank).toBe(5);
    expect(
      matchAdvisoryBoardRole("Chairman, Dept. of Electrical & Electronic Engineering")?.designation,
    ).toBe("Chairman, Department of EEE");
    expect(matchAdvisoryBoardRole("Pro Vice-Chancellor")?.rank).toBe(2);
  });

  it("allows longer research interests, biographies, and leadership messages", () => {
    const longInterest =
      "First-Principles Density Functional Theory (DFT) Modeling of Lead-Free Double Perovskite Solar Cells and Optoelectronic Materials";
    const longBio = "A".repeat(25_000);
    const longMessage = "M".repeat(4_000);

    expect(
      personAdminInput.safeParse({
        type: "staff",
        firstName: "Prof. Dr. Mohammad Ali",
        lastName: "Azadi",
        leadershipGroup: "advisory",
        designation: "Honorable Vice-Chancellor",
        interests: [longInterest],
        bio: longBio,
        message: longMessage,
      }).success,
    ).toBe(true);

    expect(
      personSelfUpdateInput.safeParse({
        interests: [longInterest],
        bio: longBio,
        message: longMessage,
      }).success,
    ).toBe(true);
  });
});

describe("computePositionRank", () => {
  it("orders Advisory Board seats strictly 1..6 and custom seats after", () => {
    const ranks = ADVISORY_BOARD_ROLES.map((r) =>
      computePositionRank({
        type: "staff",
        leadershipGroup: "advisory",
        designation: r.designation,
      }),
    );
    expect(ranks).toEqual([1, 2, 3, 4, 5, 6]);
    expect(
      computePositionRank({
        type: "staff",
        leadershipGroup: "advisory",
        designation: "Special Advisor",
      }),
    ).toBe(9);
  });

  it("orders Executive Leadership -> Coordination -> Personnel -> Faculty -> Staff -> Students", () => {
    const ordered = [
      computePositionRank({
        type: "teacher",
        leadershipGroup: "joint-director",
        designation: "Associate Professor",
      }),
      computePositionRank({
        type: "teacher",
        labRole: "chief-research-coordinator",
        designation: "Professor",
      }),
      computePositionRank({
        type: "teacher",
        labRole: "research-coordinator",
        designation: "Associate Professor",
      }),
      computePositionRank({
        type: "teacher",
        labRole: "faculty-research-member",
        designation: "Professor",
      }),
      computePositionRank({
        type: "teacher",
        labRole: "faculty-research-member",
        designation: "Associate Professor",
      }),
      computePositionRank({
        type: "teacher",
        labRole: "faculty-research-member",
        designation: "Assistant Professor",
      }),
      computePositionRank({
        type: "teacher",
        designation: "Professor",
      }),
      computePositionRank({
        type: "teacher",
        designation: "Associate Professor",
      }),
      computePositionRank({
        type: "teacher",
        designation: "Lecturer",
      }),
      computePositionRank({ type: "staff" }),
      computePositionRank({ type: "student" }),
    ];
    for (let i = 1; i < ordered.length; i++) {
      expect(ordered[i]!).toBeGreaterThan(ordered[i - 1]!);
    }
  });
});
