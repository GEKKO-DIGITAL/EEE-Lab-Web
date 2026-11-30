/**
 * Error codes are the contract between server and UI. The UI maps a code to
 * friendly copy; raw error messages never reach the browser.
 */
export const ERROR_CODES = [
  "unauthenticated",
  "forbidden",
  "pending-approval",
  "suspended",
  "not-found",
  "validation",
  "conflict",
  "rate-limited",
  "too-large",
  "invite-invalid",
  "invite-email-mismatch",
  "unavailable",
  "internal",
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

const STATUS: Record<ErrorCode, number> = {
  unauthenticated: 401,
  forbidden: 403,
  "pending-approval": 403,
  suspended: 403,
  "not-found": 404,
  validation: 422,
  conflict: 409,
  "rate-limited": 429,
  "too-large": 413,
  "invite-invalid": 410,
  "invite-email-mismatch": 403,
  unavailable: 503,
  internal: 500,
};

export function statusForError(code: ErrorCode): number {
  return STATUS[code];
}

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  /** Field-level issues for forms (path -> message). */
  readonly fieldErrors: Record<string, string> | undefined;
  /** Internal context for logs only. */
  readonly context: Record<string, unknown> | undefined;
  /** Opt-in, hand-written copy that is safe to show to the user (replaces the generic description). */
  readonly userMessage: string | undefined;

  constructor(
    code: ErrorCode,
    message?: string,
    options?: {
      fieldErrors?: Record<string, string>;
      context?: Record<string, unknown>;
      cause?: unknown;
      userMessage?: string;
    },
  ) {
    super(message ?? code, { cause: options?.cause });
    this.name = "AppError";
    this.code = code;
    this.status = STATUS[code];
    this.fieldErrors = options?.fieldErrors;
    this.context = options?.context;
    this.userMessage = options?.userMessage;
  }

  static is(e: unknown): e is AppError {
    return (
      e instanceof AppError ||
      (typeof e === "object" && e !== null && (e as AppError).name === "AppError")
    );
  }
}

export const unauthenticated = (msg?: string) => new AppError("unauthenticated", msg);
export const forbidden = (msg?: string) => new AppError("forbidden", msg);
export const notFound = (what = "Resource") => new AppError("not-found", `${what} not found`);
export const conflict = (msg?: string) => new AppError("conflict", msg);
/** A business-rule block with copy the user should actually read. */
export const blocked = (userMessage: string, code: ErrorCode = "conflict") =>
  new AppError(code, userMessage, { userMessage });
export const validation = (
  fieldErrors: Record<string, string>,
  msg = "Please check the highlighted fields",
) => new AppError("validation", msg, { fieldErrors });
