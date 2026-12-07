import type { FieldError } from "@fieldops/shared";
import type { z } from "zod";
import { validationFailed } from "./errors";

export const toFieldErrors = (issues: readonly z.core.$ZodIssue[]): FieldError[] =>
  issues.map((issue) => ({ path: issue.path.join("."), message: issue.message }));

/**
 * Parses request input (req.body, req.query, req.params) with a schema from @fieldops/shared.
 * Returns the typed, parsed value, or throws VALIDATION_FAILED with one error per field.
 *
 * A function instead of a middleware: Express 5 makes req.query read-only, and a return value
 * keeps the parsed type in the handler without casts.
 */
export const validate = <T extends z.ZodType>(schema: T, input: unknown): z.infer<T> => {
  const result = schema.safeParse(input);
  if (!result.success) throw validationFailed(toFieldErrors(result.error.issues));
  return result.data;
};
