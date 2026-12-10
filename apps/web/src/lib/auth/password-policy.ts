import { z } from "zod";

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export type PasswordRuleId = "length" | "upper" | "lower" | "number" | "special";

export type PasswordRuleResult = {
  id: PasswordRuleId;
  label: string;
  met: boolean;
};

export type PasswordStrengthLevel = 0 | 1 | 2 | 3 | 4;

export type PasswordStrength = {
  level: PasswordStrengthLevel;
  label: "" | "Weak" | "Fair" | "Good" | "Strong";
  rules: PasswordRuleResult[];
  allMet: boolean;
};

const RULES: Array<{ id: PasswordRuleId; label: string; test: (v: string) => boolean }> = [
  { id: "length", label: "At least 8 characters", test: (v) => v.length >= PASSWORD_MIN_LENGTH },
  { id: "upper", label: "Uppercase letter (A-Z)", test: (v) => /[A-Z]/.test(v) },
  { id: "lower", label: "Lowercase letter (a-z)", test: (v) => /[a-z]/.test(v) },
  { id: "number", label: "Number (0-9)", test: (v) => /\d/.test(v) },
  { id: "special", label: "Special character (!@#$)", test: (v) => /[^A-Za-z0-9]/.test(v) },
];

export function evaluatePasswordStrength(password: string): PasswordStrength {
  const rules: PasswordRuleResult[] = RULES.map((r) => ({
    id: r.id,
    label: r.label,
    met: r.test(password),
  }));

  if (!password) {
    return { level: 0, label: "", rules, allMet: false };
  }

  const metCount = rules.filter((r) => r.met).length;
  const hasMinLength = rules[0]!.met;
  const allMet = metCount === rules.length;

  let level: PasswordStrengthLevel;
  if (allMet) {
    level = 4;
  } else if (metCount >= 4 && hasMinLength) {
    level = 3;
  } else if (metCount >= 3) {
    level = 2;
  } else {
    level = 1;
  }

  const labels: Record<PasswordStrengthLevel, PasswordStrength["label"]> = {
    0: "",
    1: "Weak",
    2: "Fair",
    3: "Good",
    4: "Strong",
  };

  return { level, label: labels[level], rules, allMet };
}

/** Shared client + server Zod schema for new passwords (sign-up, invites, and password reset). */
export const strongPasswordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters`)
  .max(PASSWORD_MAX_LENGTH, `Keep passwords under ${PASSWORD_MAX_LENGTH} characters`)
  .regex(/[A-Z]/, "Include at least one uppercase letter")
  .regex(/[a-z]/, "Include at least one lowercase letter")
  .regex(/\d/, "Include at least one number")
  .regex(/[^A-Za-z0-9]/, "Include at least one special character");
