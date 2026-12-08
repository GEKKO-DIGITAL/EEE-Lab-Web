// @vitest-environment node
import { describe, expect, it } from "vitest";

import { evaluatePasswordStrength, strongPasswordSchema } from "./password-policy";

describe("password policy", () => {
  it("evaluates empty, weak, fair, good, and strong passwords", () => {
    expect(evaluatePasswordStrength("")).toMatchObject({ level: 0, label: "", allMet: false });
    expect(evaluatePasswordStrength("abc")).toMatchObject({
      level: 1,
      label: "Weak",
      allMet: false,
    });
    expect(evaluatePasswordStrength("Abc123")).toMatchObject({
      level: 2,
      label: "Fair",
      allMet: false,
    });
    // Short passwords with all character classes stay capped at Fair until 8+ chars.
    expect(evaluatePasswordStrength("Ab1!")).toMatchObject({
      level: 2,
      label: "Fair",
      allMet: false,
    });
    expect(evaluatePasswordStrength("Abcdef12")).toMatchObject({
      level: 3,
      label: "Good",
      allMet: false,
    });
    expect(evaluatePasswordStrength("Abcdef1!")).toMatchObject({
      level: 4,
      label: "Strong",
      allMet: true,
    });
  });

  it("enforces all constraints via strongPasswordSchema", () => {
    expect(strongPasswordSchema.safeParse("short1!A").success).toBe(true);
    expect(strongPasswordSchema.safeParse("Sh1!").success).toBe(false);
    expect(strongPasswordSchema.safeParse("lowercase1!").success).toBe(false);
    expect(strongPasswordSchema.safeParse("UPPERCASE1!").success).toBe(false);
    expect(strongPasswordSchema.safeParse("NoNumbers!").success).toBe(false);
    expect(strongPasswordSchema.safeParse("NoSpecial1").success).toBe(false);
  });
});
