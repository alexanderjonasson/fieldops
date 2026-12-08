import { rateLimit } from "express-rate-limit";
import { DomainError } from "../lib/errors";
import { env } from "../lib/env";

/**
 * Limits requests per client IP (req.ip, see TRUST_PROXY_HOPS) for routes that Better Auth's own
 * limiter does not cover, because they call auth.api.* on the server. Answers 429 RATE_LIMITED
 * as problem+json. The store is in memory: one API instance (docs/security.md).
 */
export const createRateLimit = ({
  windowMs,
  limit,
  enabled = env.NODE_ENV !== "test",
}: {
  windowMs: number;
  limit: number;
  /** Off under tests, which sign up many times from one address. Tests turn it on to check it. */
  enabled?: boolean;
}) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: () => !enabled,
    handler: (_req, _res, next) =>
      next(
        new DomainError("RATE_LIMITED", "Too many requests", {
          detail: "Too many attempts. Please wait a while and try again.",
        }),
      ),
  });
