import type { ErrorCode, FieldError, ProblemDetails } from "@fieldops/shared";

/** Every failed API call becomes an ApiError, so the UI handles one error shape (ADR-008). */
export class ApiError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly fieldErrors: FieldError[];
  readonly requestId: string | undefined;

  constructor(problem: ProblemDetails) {
    super(problem.detail ?? problem.title);
    this.name = "ApiError";
    this.status = problem.status;
    this.code = problem.code;
    this.fieldErrors = problem.errors ?? [];
    this.requestId = problem.requestId;
  }
}

/** 409 VERSION_CONFLICT: someone saved the row after this client read it (ADR-010). */
export const isVersionConflict = (error: unknown) =>
  error instanceof ApiError && error.code === "VERSION_CONFLICT";
