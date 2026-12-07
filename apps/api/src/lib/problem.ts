import type { Response } from "express";
import type { ErrorCode, FieldError, ProblemDetails } from "@fieldops/shared";

// shortcut: minimal problem+json helper, replaced by DomainError + error middleware in FO-013
export const sendProblem = (
  res: Response,
  status: number,
  code: ErrorCode,
  title: string,
  errors?: FieldError[],
) => {
  const body: ProblemDetails = {
    type: `https://fieldops.dev/errors/${code.toLowerCase().replaceAll("_", "-")}`,
    title,
    status,
    code,
    ...(errors ? { errors } : {}),
  };
  res.status(status).type("application/problem+json").json(body);
};
