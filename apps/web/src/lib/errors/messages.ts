import type { ErrorCode } from "./app-error";

/** Friendly, non-technical copy shown to users. Keep these calm and actionable. */
export const USER_MESSAGES: Record<ErrorCode, { title: string; description: string }> = {
  unauthenticated: {
    title: "Please sign in",
    description: "Your session has ended. Sign in again to continue.",
  },
  forbidden: {
    title: "You don't have access to this",
    description: "If you think you should, ask a department admin to update your role.",
  },
  "pending-approval": {
    title: "Your account is awaiting approval",
    description: "An admin will review your registration shortly. We'll email you when it's ready.",
  },
  suspended: {
    title: "This account is suspended",
    description: "Contact the department office if you believe this is a mistake.",
  },
  "not-found": {
    title: "We couldn't find that",
    description: "It may have been moved or removed.",
  },
  validation: {
    title: "Some details need attention",
    description: "Please check the highlighted fields and try again.",
  },
  conflict: {
    title: "That already exists",
    description: "Something with the same details is already on record.",
  },
  "rate-limited": {
    title: "Too many attempts",
    description: "Please wait a moment before trying again.",
  },
  "too-large": {
    title: "That file is too large",
    description: "Please choose a smaller file and try again.",
  },
  "invite-invalid": {
    title: "This invitation can't be used",
    description:
      "It may have expired, been used already, or been withdrawn. Ask the person who invited you for a new link.",
  },
  "invite-email-mismatch": {
    title: "That's a different email",
    description: "Please sign in with the email address the invitation was sent to.",
  },
  unavailable: {
    title: "Temporarily unavailable",
    description: "We're having trouble reaching the server. Please try again in a minute.",
  },
  internal: {
    title: "Something went wrong",
    description: "We've been notified. Please try again shortly.",
  },
};

export function toUserMessage(code: ErrorCode) {
  return USER_MESSAGES[code] ?? USER_MESSAGES.internal;
}
