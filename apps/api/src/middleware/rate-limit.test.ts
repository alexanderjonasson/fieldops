import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { problemDetailsSchema } from "@fieldops/shared";
import { clientIpHeader, setClientIp } from "../lib/client-ip";
import { errorHandler } from "./error-handler";
import { createRateLimit, createSignInLimit } from "./rate-limit";

/** Four hops trusted, like production: Vercel, Cloudflare and Render's own two (DEPLOY.md). */
const appWithLimit = (limit: number) => {
  const app = express();
  app.set("trust proxy", 4);
  app.use(setClientIp);
  app.post("/limited", createRateLimit({ windowMs: 60_000, limit, enabled: true }), (req, res) => {
    res.json({ ip: req.headers[clientIpHeader] });
  });
  app.use(errorHandler);
  return app;
};

// What the API sees: the client as Vercel reported it, then Vercel, Cloudflare and Render.
const via = (client: string, spoofed?: string) =>
  [spoofed, client, "76.76.21.1", "172.64.0.1", "10.0.0.1"].filter(Boolean).join(", ");

describe("client IP and rate limit (FO-055)", () => {
  it("takes the client four hops in, so a spoofed leftmost address changes nothing", async () => {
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

describe("sign-in limit per account", () => {
  const app = () => {
    const app = express();
    app.set("trust proxy", 4);
    app.use(express.json());
    app.post("/sign-in", createSignInLimit({ enabled: true }), (req, res) => {
      const { password } = req.body as { password: string };
      res.sendStatus(password === "right" ? 200 : 401);
    });
    app.use(errorHandler);
    return app;
  };
  let client = 0;
  // Every request from a new address: the limit follows the account.
  const signIn = (to: express.Express, email: string, password: string) =>
    request(to)
      .post("/sign-in")
      .set("X-Forwarded-For", via(`203.0.113.${++client}`))
      .send({ email, password });

  it("stops after 10 wrong passwords, from any address, and leaves other accounts alone", async () => {
    const to = app();
    for (let i = 0; i < 10; i++) await signIn(to, "ada@example.test", "wrong").expect(401);

    const blocked = await signIn(to, "ADA@example.test", "right").expect(429);
    expect(problemDetailsSchema.parse(blocked.body).code).toBe("RATE_LIMITED");
    await signIn(to, "bo@example.test", "right").expect(200);
  });

  it("does not count successful sign-ins", async () => {
    const to = app();
    for (let i = 0; i < 12; i++) await signIn(to, "ada@example.test", "right").expect(200);
  });

  it("refuses a body without an email, which would have no limit", async () => {
    await request(app()).post("/sign-in").type("text").send("email=ada@example.test").expect(400);
  });
});
