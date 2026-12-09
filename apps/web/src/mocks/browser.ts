import { http, HttpResponse } from "msw";
import { setupWorker } from "msw/browser";
import { handlers } from "./handlers";

/**
 * Anything under /api without a handler, such as Better Auth's /api/auth: answered here, so a
 * preview deployment never reaches the real API behind the /api rewrite (FO-048).
 */
const noBackend = http.all("*/api/*", () =>
  HttpResponse.json(
    {
      type: "about:blank",
      title: "Not available with sample data",
      status: 503,
      code: "INTERNAL",
    },
    { status: 503, headers: { "Content-Type": "application/problem+json" } },
  ),
);

export const worker = setupWorker(...handlers, noBackend);
