import type { FieldValues, Path, UseFormReturn } from "react-hook-form";

/** Push server-side field errors (from an ActionResult) into a RHF form. */
export function applyFieldErrors<T extends FieldValues>(
  form: UseFormReturn<T>,
  fieldErrors: Record<string, string> | undefined,
) {
  if (!fieldErrors) return;
  for (const [key, message] of Object.entries(fieldErrors)) {
    if (key === "_") continue;
    form.setError(key as Path<T>, { type: "server", message });
  }
}
