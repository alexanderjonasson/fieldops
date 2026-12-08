import type { RequestHandler } from "express";

/** The only header Better Auth reads the client IP from (auth.ts). */
export const clientIpHeader = "x-fieldops-client-ip";

/**
 * Overwrites the client IP header with req.ip, which trusts exactly TRUST_PROXY_HOPS proxies.
 * Better Auth's own reading of X-Forwarded-For takes the leftmost address, which a client can
 * set, or gives up when there is more than one (docs/security.md, finding 2).
 */
export const setClientIp: RequestHandler = (req, _res, next) => {
  if (req.ip) req.headers[clientIpHeader] = req.ip;
  else delete req.headers[clientIpHeader];
  next();
};
