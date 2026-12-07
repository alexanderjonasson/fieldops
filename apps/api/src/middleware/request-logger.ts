import { randomUUID } from "node:crypto";
import { pinoHttp } from "pino-http";
import { logger } from "../lib/logger";

// A caller's ID is reused only if it is short and plain, so it cannot inject text into logs.
const safeRequestId = /^[\w.-]{1,128}$/;

/**
 * Gives every request an ID (req.id), echoes it in the X-Request-Id header, and logs one line
 * when the response is sent. Error responses carry the same ID as `requestId`, so a user's
 * report can be matched to the log line.
 */
export const requestLogger = pinoHttp({
  logger,
  genReqId: (req, res) => {
    const incoming = req.headers["x-request-id"];
    const id =
      typeof incoming === "string" && safeRequestId.test(incoming) ? incoming : randomUUID();
    res.setHeader("X-Request-Id", id);
    return id;
  },
  customLogLevel: (_req, res, error) => {
    if (error || res.statusCode >= 500) return "error";
    if (res.statusCode >= 400) return "warn";
    return "info";
  },
});
