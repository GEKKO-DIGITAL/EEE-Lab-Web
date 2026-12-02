import "server-only";

import { NextResponse } from "next/server";

import { toFailure } from "@/lib/errors/action-result";
import { statusForError } from "@/lib/errors/app-error";

/**
 * Convert a thrown error inside a Route Handler into the standard JSON failure
 * envelope with its canonical HTTP status code from `AppError`.
 */
export function errorResponse(
  name: string,
  error: unknown,
  opts: { validationStatus?: number } = {},
) {
  const failure = toFailure(name, error);
  if (failure.ok) return NextResponse.json(failure, { status: 200 });
  const status =
    failure.error.code === "validation" && opts.validationStatus !== undefined
      ? opts.validationStatus
      : statusForError(failure.error.code);
  return NextResponse.json(failure, { status });
}
