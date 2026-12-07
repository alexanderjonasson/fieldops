import type { NextFunction, Request, Response } from "express";
import { trustedOrigins } from "../lib/origins";
import { sendProblem } from "../lib/problem";

/**
 * CSRF guard for our own routes that set a session cookie. Better Auth checks the origin
 * on its HTTP endpoints, but not when we call auth.api.* from the server.
 */
export const requireTrustedOrigin = (req: Request, res: Response, next: NextFunction) => {
  const origin = req.get("origin");
  if (!origin || !trustedOrigins.includes(origin)) {
    sendProblem(res, 403, "FORBIDDEN", "Request origin is not allowed");
    return;
  }
  next();
};
