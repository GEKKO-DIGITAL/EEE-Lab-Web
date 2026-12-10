import { describe, expect, it } from "vitest";

import {
  ADVISORY_BOARD_ROLES,
  advisorySeatOf,
  LAB_ROLE_LABEL,
  LAB_ROLE_TIERS,
  labRole,
  personAdminInput,
  personSchema,
  personSelfUpdateInput,
} from "./person";

describe("labRole", () => {
  it("includes supervisor under Research Management and Coordination", () => {
    expect(labRole.safeParse("supervisor").success).toBe(true);
    expect(LAB_ROLE_LABEL.supervisor).toBe("Supervisor");
    const coordination = LAB_ROLE_TIERS.find((t) => t.key === "coordination");
    expect(coordination?.roles).toContain("supervisor");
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
        labRole: "supervisor",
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
    expect(advisorySeatOf("Vice-Chancellor")).toBe("Chairman");
    expect(advisorySeatOf("Honorable Pro-Vice-Chancellor")).toBe("Member");
    expect(advisorySeatOf("Dean, FSE")).toBe("Member");
    expect(advisorySeatOf("Chairman, Department of EEE")).toBe("Member");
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
