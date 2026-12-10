"use client";

import { Check, Circle } from "lucide-react";

import { evaluatePasswordStrength, type PasswordStrengthLevel } from "@/lib/auth/password-policy";
import { cn } from "@/lib/utils";

const STRENGTH_BAR_TONE: Record<PasswordStrengthLevel, string> = {
  0: "bg-border",
  1: "bg-destructive",
  2: "bg-warning",
  3: "bg-info",
  4: "bg-success",
};

const STRENGTH_TEXT_TONE: Record<PasswordStrengthLevel, string> = {
  0: "text-muted-foreground",
  1: "text-destructive",
  2: "text-warning",
  3: "text-info",
  4: "text-success",
};

export function PasswordStrengthMeter({ password }: { password: string }) {
  const strength = evaluatePasswordStrength(password);

  return (
    <div className="flex flex-col gap-2 pt-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">Password strength</span>
        {strength.level > 0 ? (
          <span
            aria-live="polite"
            className={cn("font-medium", STRENGTH_TEXT_TONE[strength.level])}
          >
            {strength.label}
          </span>
        ) : null}
      </div>
      <div
        role="progressbar"
        aria-label="Password strength"
        aria-valuemin={0}
        aria-valuemax={4}
        aria-valuenow={strength.level}
        aria-valuetext={strength.label || "Empty"}
        className="grid grid-cols-4 gap-1.5"
      >
        {[1, 2, 3, 4].map((segment) => (
          <span
            key={segment}
            className={cn(
              "h-1.5 rounded-full transition-colors duration-200",
              strength.level >= segment ? STRENGTH_BAR_TONE[strength.level] : "bg-border",
            )}
          />
        ))}
      </div>
      <ul className="grid grid-cols-1 gap-1 pt-0.5 text-xs sm:grid-cols-2">
        {strength.rules.map((rule) => (
          <li
            key={rule.id}
            className={cn(
              "flex items-center gap-1.5 transition-colors",
              rule.met ? "text-success" : "text-muted-foreground",
            )}
          >
            {rule.met ? (
              <Check className="size-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Circle className="size-3 shrink-0 opacity-60" aria-hidden="true" />
            )}
            <span>{rule.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
