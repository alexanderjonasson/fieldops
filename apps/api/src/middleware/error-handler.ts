import type { ErrorRequestHandler, RequestHandler, Response } from "express";
import type { ErrorCode, FieldError, ProblemDetails } from "@fieldops/shared";
import { DomainError, notFound } from "../lib/errors";

type Problem = {
  status: number;
  code: ErrorCode;
  title: string;
  detail?: string | undefined;
  errors?: FieldError[] | undefined;
};

const sendProblem = (res: Response, requestId: string | undefined, problem: Problem) => {
  const body: ProblemDetails = {
    type: `https://fieldops.dev/errors/${problem.code.toLowerCase().replaceAll("_", "-")}`,
    title: problem.title,
    status: problem.status,
    code: problem.code,
    ...(requestId ? { requestId } : {}),
    ...(problem.detail ? { detail: problem.detail } : {}),
    ...(problem.errors ? { errors: problem.errors } : {}),
  };
  res.status(problem.status).type("application/problem+json").json(body);
};

/** Errors from express.json() (body-parser) carry `type` and a 4xx `status`. */
const isBodyParserError = (error: unknown): error is { type: string; status: number } =>
  typeof error === "object" &&
  error !== null &&
  "type" in error &&
  typeof error.type === "string" &&
  error.type.startsWith("entity.") &&
  "status" in error &&
  typeof error.status === "number";

/** Unknown /api paths answer problem+json too, not Express's HTML page. */
export const notFoundHandler: RequestHandler = () => {
  throw notFound("Endpoint");
};

/**
 * The one place errors become responses (ADR-008). DomainError keeps its code and status.
 * Anything else is logged with its stack and answered with a bare 500: no message, no stack.
 */
export const errorHandler: ErrorRequestHandler = (error: unknown, req, res, next) => {
  // Too late to send a problem body; let Express close the connection.
  if (res.headersSent) {
    next(error);
    return;
  }
  // Set by requestLogger, which always generates a string.
  const requestId = typeof req.id === "string" ? req.id : undefined;

  if (error instanceof DomainError) {
    sendProblem(res, requestId, {
      status: error.status,
      code: error.code,
      title: error.title,
      detail: error.detail,
      errors: error.fieldErrors,
    });
    return;
  }

  if (isBodyParserError(error) && error.status < 500) {
    const title =
      error.type === "entity.too.large" ? "Request body too large" : "Malformed request body";
    sendProblem(res, requestId, { status: error.status, code: "VALIDATION_FAILED", title });
    return;
  }

  req.log.error({ err: error }, "Unhandled error");
  sendProblem(res, requestId, { status: 500, code: "INTERNAL", title: "Something went wrong" });
};
