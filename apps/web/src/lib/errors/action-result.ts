import { ZodError } from "zod";

import { AppError, type ErrorCode } from "./app-error";
import { toUserMessage } from "./messages";

/**
 * Every server action returns this shape. Components never see thrown errors;
 * they branch on `ok` and show `error.title/description` or field errors.
 */
export type ActionResult<T = void> =
  | { ok: true; data: T }
  | {
      ok: false;
      error: {
        code: ErrorCode;
        title: string;
        description: string;
        fieldErrors?: Record<string, string>;
      };
    };

export function ok<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

export function fail<T = never>(
  code: ErrorCode,
  fieldErrors?: Record<string, string>,
  override?: string,
): ActionResult<T> {
  const m = toUserMessage(code);
  return {
    ok: false,
    error: { code, title: m.title, description: override ?? m.description, fieldErrors },
  };
}

function zodToFieldErrors(err: ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.join(".") || "_";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

/**
 * Wrap a server action body. Converts AppError/ZodError into a safe result and
 * logs anything unexpected on the server only.
 */
export async function safeAction<T>(name: string, fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return ok(await fn());
  } catch (e) {
    return toFailure<T>(name, e);
  }
}

export function toFailure<T>(name: string, e: unknown): ActionResult<T> {
  if (e instanceof ZodError) return fail<T>("validation", zodToFieldErrors(e));
  if (AppError.is(e)) {
    if (e.code === "internal" || e.code === "unavailable") {
      console.error(`[action:${name}]`, e.message, e.context ?? "", e.cause ?? "");
    }
    return fail<T>(e.code, e.fieldErrors, e.userMessage);
  }
  // Next.js redirect()/notFound() throw special errors that must propagate.
  if (
    typeof e === "object" &&
    e &&
    "digest" in e &&
    typeof (e as { digest: unknown }).digest === "string"
  ) {
    throw e;
  }
  console.error(`[action:${name}] unexpected`, e);
  return fail<T>("internal");
}
