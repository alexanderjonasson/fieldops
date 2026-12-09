import type { ErrorCode, FieldError } from "@fieldops/shared";

const statusForCode: Record<ErrorCode, number> = {
  VALIDATION_FAILED: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  VERSION_CONFLICT: 409,
  INVALID_TRANSITION: 409,
  INVITATION_UNAVAILABLE: 410,
  RATE_LIMITED: 429,
  LAST_OWNER: 409,
  INTERNAL: 500,
};

/**
 * An expected failure with a stable code. Throw it anywhere (route, service, middleware): the
 * error handler turns it into a problem+json response (ADR-008). Anything else thrown is a bug
 * and becomes a 500 INTERNAL without details.
 */
export class DomainError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  /** Short, stable summary for the problem `title`. */
  readonly title: string;
  readonly fieldErrors: FieldError[] | undefined;

  constructor(
    code: ErrorCode,
    title: string,
    options: { detail?: string; fieldErrors?: FieldError[]; status?: number } = {},
  ) {
    super(options.detail ?? title);
    this.name = "DomainError";
    this.code = code;
    this.status = options.status ?? statusForCode[code];
    this.title = title;
    this.fieldErrors = options.fieldErrors;
  }

  /** Text for the problem `detail`, when it adds something to the title. */
  get detail(): string | undefined {
    return this.message === this.title ? undefined : this.message;
  }
}

export const validationFailed = (fieldErrors: FieldError[]) =>
  new DomainError("VALIDATION_FAILED", "Validation failed", { fieldErrors });

export const unauthenticated = () => new DomainError("UNAUTHENTICATED", "Sign in to continue");

export const forbidden = (detail?: string) =>
  new DomainError("FORBIDDEN", "Not allowed", detail ? { detail } : {});

/** Also for resources in another organization: they do not exist for this actor (ADR-008). */
export const notFound = (what = "Resource") => new DomainError("NOT_FOUND", `${what} not found`);

export const invalidTransition = (detail: string) =>
  new DomainError("INVALID_TRANSITION", "This status change is not allowed", { detail });

export const lastOwner = () =>
  new DomainError("LAST_OWNER", "An organization needs at least one owner", {
    detail: "Make someone else an owner first.",
  });

export const versionConflict = () =>
  new DomainError("VERSION_CONFLICT", "Someone else changed this. Reload and try again.");
