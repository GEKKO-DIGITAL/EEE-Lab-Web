import { describe, expect, it } from "vitest";

import {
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
