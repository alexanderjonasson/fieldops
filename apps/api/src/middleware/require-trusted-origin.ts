import type { NextFunction, Request, Response } from "express";
import { trustedOrigins } from "../lib/origins";
import { forbidden } from "../lib/errors";

/**
 * CSRF guard for our own routes that set a session cookie. Better Auth checks the origin
 * on its HTTP endpoints, but not when we call auth.api.* from the server.
 */
export const requireTrustedOrigin = (req: Request, _res: Response, next: NextFunction) => {
  const origin = req.get("origin");
  if (!origin || !trustedOrigins.includes(origin)) {
    throw forbidden("Request origin is not allowed");
  }
  next();
};
