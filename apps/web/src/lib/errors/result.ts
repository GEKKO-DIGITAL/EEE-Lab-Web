import { type ErrorCode } from "./app-error";
import { toUserMessage } from "./messages";

/**
 * Edge-safe result helpers (no Node-only imports), shared by middleware and server code.
 * Server actions should import from `action-result`, which re-exports these.
 */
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
