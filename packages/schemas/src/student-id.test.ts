import { describe, expect, it } from "vitest";

import {
  isStudentIdFormat,
  normalizeStudentId,
  optionalStudentIdInput,
  STUDENT_ID_PLACEHOLDER,
  personAdminInput,
} from "./index";

describe("student / alumni ID format", () => {
  it("documents the canonical placeholder", () => {
    expect(STUDENT_ID_PLACEHOLDER).toBe("E112233");
    expect(isStudentIdFormat(STUDENT_ID_PLACEHOLDER)).toBe(true);
  });

  it("accepts any student or alumni ID format up to 40 characters", () => {
    expect(optionalStudentIdInput.safeParse("E112233").success).toBe(true);
    expect(optionalStudentIdInput.safeParse("e112233").success).toBe(true);
    expect(normalizeStudentId("e112233")).toBe("E112233");
    expect(optionalStudentIdInput.safeParse("").data).toBe("");
    expect(optionalStudentIdInput.safeParse("E11223").success).toBe(true);
    expect(optionalStudentIdInput.safeParse("E1122334").success).toBe(true);
    expect(optionalStudentIdInput.safeParse("C221022").success).toBe(true);
    expect(optionalStudentIdInput.safeParse("2019-1-80-001").success).toBe(true);
    expect(optionalStudentIdInput.safeParse("X".repeat(41)).success).toBe(false);
  });

  it("allows free-form student and alumni IDs on admin person writes", () => {
    expect(
      personAdminInput.safeParse({
        type: "student",
        firstName: "Ada",
        lastName: "Lovelace",
        studentId: "E112233",
      }).success,
    ).toBe(true);
    expect(
      personAdminInput.safeParse({
        type: "alumni",
        firstName: "Ada",
        lastName: "Lovelace",
        studentId: "2019-1-80-001",
      }).success,
    ).toBe(true);
    expect(
      personAdminInput.safeParse({
        type: "student",
        firstName: "Ada",
        lastName: "Lovelace",
        studentId: "X".repeat(41),
      }).success,
    ).toBe(false);
  });
});
