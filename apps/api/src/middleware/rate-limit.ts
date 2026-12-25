import { rateLimit, type Options } from "express-rate-limit";
import { z } from "zod";
import { DomainError } from "../lib/errors";
import { env } from "../lib/env";
import { validate } from "../lib/validate";

/**
 * Limits requests per client IP (req.ip, see TRUST_PROXY_HOPS) for routes that Better Auth's own
 * limiter does not cover, because they call auth.api.* on the server. Answers 429 RATE_LIMITED
 * as problem+json. The store is in memory: one API instance (docs/security.md).
 */
export const createRateLimit = ({
  windowMs,
  limit,
  enabled = env.NODE_ENV !== "test",
  ...options
}: {
  windowMs: number;
  limit: number;
  /** Off under tests, which sign up many times from one address. Tests turn it on to check it. */
  enabled?: boolean;
} & Partial<Pick<Options, "keyGenerator" | "requestWasSuccessful" | "skipSuccessfulRequests">>) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: () => !enabled,
    ...options,
    handler: (_req, _res, next) =>
      next(
        new DomainError("RATE_LIMITED", "Too many requests", {
          detail: "Too many attempts. Please wait a while and try again.",
        }),
      ),
  });

const signInBodySchema = z.object({ email: z.string() });

/**
 * At most 10 wrong passwords per account in 15 minutes, whatever address they come from: a client
 * that calls the API host directly can choose its address (docs/security.md). Unknown emails count
 * too, so the answer does not reveal which ones have an account. Needs express.json() before it.
 */
export const createSignInLimit = (options: { enabled?: boolean } = {}) =>
  createRateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    // Better Auth looks the user up by the lowercased email. A body without one stops here (400).
    keyGenerator: (req) => validate(signInBodySchema, req.body).email.toLowerCase(),
    skipSuccessfulRequests: true,
    requestWasSuccessful: (_req, res) => res.statusCode !== 401,
    ...options,
  });
