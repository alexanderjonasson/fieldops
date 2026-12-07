import type { FieldError } from "@fieldops/shared";
import type { z } from "zod";

export type FieldErrors<T> = Partial<Record<keyof T & string, string>>;

/** First message per field, from client-side Zod issues or the API's problem `errors`. */
export function toFieldErrors<T>(
  issues: readonly (z.core.$ZodIssue | FieldError)[],
): FieldErrors<T> {
  const errors: Record<string, string> = {};
  for (const issue of issues) {
    const path = Array.isArray(issue.path) ? issue.path.join(".") : String(issue.path);
    errors[path] ??= issue.message;
  }
  return errors as FieldErrors<T>;
}

/** Moves focus to the first field with an error, in form order. */
export function focusFirstError(form: HTMLFormElement | null) {
  form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
}
