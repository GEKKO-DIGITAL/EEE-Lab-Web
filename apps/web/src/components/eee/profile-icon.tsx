import { UserRound } from "lucide-react";

import { cn } from "@/lib/utils";

/** Every kind of person or account the UI can draw. Person types and roles both map onto it. */
export type ProfileKind =
  "student" | "alumni" | "teacher" | "staff" | "admin" | "superadmin" | "masteradmin" | "pending";

const SIZE = {
  xs: { box: "size-6", icon: "size-3.5" },
  sm: { box: "size-8", icon: "size-4.5" },
  md: { box: "size-10", icon: "size-5.5" },
  lg: { box: "size-14", icon: "size-8" },
} as const;

/** Human label used for the accessible name and for role legends. */
export const PROFILE_KIND_LABEL: Record<ProfileKind, string> = {
  student: "Student",
  alumni: "Alumni",
  teacher: "Teacher",
  staff: "Staff",
  admin: "Admin",
  superadmin: "Super admin",
  masteradmin: "Master admin",
  pending: "Pending",
};

/**
 * The one way we show a person. No photos anywhere: a profile glyph whose hue tells you what kind
 * of member it is (student blue, alumni teal, teacher copper, staff green, admin violet, super admin
 * rose, master admin gold, pending slate). Colours are tokens, so light and dark both stay legible.
 *
 * - `size`: avatar-sized circle (`xs`..`lg`).
 * - `fill`: stretches to its (relative) parent, for directory cards and profile headers.
 */
export function ProfileIcon({
  kind,
  size = "sm",
  fill = false,
  rounded = "rounded-full",
  title,
  className,
}: {
  kind: ProfileKind;
  size?: keyof typeof SIZE;
  fill?: boolean;
  rounded?: string;
  /** Pass to expose the kind to assistive tech; omit when the name is already shown next to it. */
  title?: string;
  className?: string;
}) {
  const s = SIZE[size];
  return (
    <span
      data-kind={kind}
      data-variant={fill ? "fill" : "chip"}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      className={cn(
        "profile-icon flex shrink-0 select-none items-center justify-center",
        fill ? "absolute inset-0" : s.box,
        rounded,
        className,
      )}
    >
      <UserRound
        className={fill ? "size-1/3 max-h-24 min-h-8 min-w-8 max-w-24" : s.icon}
        strokeWidth={fill ? 1.5 : 2}
      />
    </span>
  );
}

/** Roles and person types are almost the same vocabulary; unknown values fall back to student. */
export function profileKindOf(value: string | null | undefined): ProfileKind {
  switch (value) {
    case "student":
    case "alumni":
    case "teacher":
    case "staff":
    case "admin":
    case "superadmin":
    case "masteradmin":
    case "pending":
      return value;
    default:
      return "student";
  }
}
