import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { problemDetailsSchema } from "@fieldops/shared";
import { clientIpHeader, setClientIp } from "../lib/client-ip";
import { errorHandler } from "./error-handler";
import { createRateLimit } from "./rate-limit";

/** Two hops trusted, like production: Vercel, then Render. */
const appWithLimit = (limit: number) => {
  const app = express();
  app.set("trust proxy", 2);
  app.use(setClientIp);
  app.post("/limited", createRateLimit({ windowMs: 60_000, limit, enabled: true }), (req, res) => {
    res.json({ ip: req.headers[clientIpHeader] });
  });
  app.use(errorHandler);
  return app;
};

// What Render sees: the client as Vercel reported it, then Vercel's own address.
const via = (client: string, spoofed?: string) =>
  [spoofed, client, "76.76.21.1"].filter(Boolean).join(", ");

describe("client IP and rate limit (FO-055)", () => {
  it("takes the client two hops in, so a spoofed leftmost address changes nothing", async () => {
    const app = appWithLimit(10);
    const response = await request(app)
      .post("/limited")
      .set("X-Forwarded-For", via("203.0.113.7", "1.2.3.4"))
      .set(clientIpHeader, "9.9.9.9")
      .expect(200);
    expect(response.body).toEqual({ ip: "203.0.113.7" });
  });

  it("answers 429 problem+json per client once the limit is used up", async () => {
    const app = appWithLimit(2);
    const from = (client: string) =>
      request(app).post("/limited").set("X-Forwarded-For", via(client));

    await from("203.0.113.7").expect(200);
    await from("203.0.113.7").expect(200);
    const blocked = await from("203.0.113.7").expect(429);
    expect(blocked.headers["content-type"]).toContain("application/problem+json");
    expect(problemDetailsSchema.parse(blocked.body).code).toBe("RATE_LIMITED");
    expect(blocked.headers["retry-after"]).toBeDefined();

    // Someone else behind the same proxies has their own bucket.
    await from("198.51.100.4").expect(200);
  });
});
