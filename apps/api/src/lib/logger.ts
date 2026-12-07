import { pino } from "pino";
import { env } from "./env";

/**
 * JSON logs to stdout (Render collects them). Never log secrets: cookies and auth headers are
 * redacted, and request bodies are not logged at all.
 */
export const logger = pino({
  level: env.LOG_LEVEL ?? (env.NODE_ENV === "test" ? "silent" : "info"),
  redact: {
    paths: [
      "req.headers.cookie",
      "req.headers.authorization",
      'res.headers["set-cookie"]',
      "*.password",
    ],
    censor: "[redacted]",
  },
});
