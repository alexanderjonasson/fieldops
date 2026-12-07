import type { AddressInfo } from "node:net";
import express from "express";
import { z } from "zod";
import { afterAll, describe, expect, it } from "vitest";
import { app } from "../app";
import { notFound, versionConflict } from "../lib/errors";
import { validate } from "../lib/validate";
import { errorHandler } from "./error-handler";
import { requestLogger } from "./request-logger";

// A small app with routes that fail on purpose, wired like the real one.
const failing = express();
failing.use(requestLogger);
failing.use(express.json());
failing.get("/not-found", () => {
  throw notFound("Customer");
});
failing.get("/conflict", async () => {
  await Promise.resolve();
  throw versionConflict();
});
failing.post("/validate", (req, res) => {
  const input = validate(z.object({ name: z.string().min(1, "Name is required") }), req.body);
  res.json(input);
});
failing.get("/bug", () => {
  throw new Error("connection to db-internal.example:5432 refused");
});
failing.use(errorHandler);

const listen = (server: express.Express) => {
  const running = server.listen(0);
  return {
    url: (path: string) => `http://localhost:${(running.address() as AddressInfo).port}${path}`,
    close: () => running.close(),
  };
};

const real = listen(app);
const test = listen(failing);
afterAll(() => {
  real.close();
  test.close();
});

const problemOf = async (response: Response) => {
  expect(response.headers.get("content-type")).toContain("application/problem+json");
  return (await response.json()) as Record<string, unknown>;
};

describe("errorHandler", () => {
  it("turns a thrown DomainError into problem+json with the request ID", async () => {
    const response = await fetch(test.url("/not-found"));
    const problem = await problemOf(response);

    expect(response.status).toBe(404);
    expect(problem).toMatchObject({ status: 404, code: "NOT_FOUND", title: "Customer not found" });
    expect(problem.requestId).toBe(response.headers.get("x-request-id"));
  });

  it("handles errors from async handlers", async () => {
    const response = await fetch(test.url("/conflict"));

    expect(response.status).toBe(409);
    expect(await problemOf(response)).toMatchObject({ code: "VERSION_CONFLICT" });
  });

  it("answers VALIDATION_FAILED with one error per field", async () => {
    const response = await fetch(test.url("/validate"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "" }),
    });

    expect(response.status).toBe(400);
    expect(await problemOf(response)).toMatchObject({
      code: "VALIDATION_FAILED",
      errors: [{ path: "name", message: "Name is required" }],
    });
  });

  it("hides the message and stack of unexpected errors", async () => {
    const response = await fetch(test.url("/bug"));
    const text = await response.clone().text();

    expect(response.status).toBe(500);
    expect(await problemOf(response)).toMatchObject({ code: "INTERNAL" });
    expect(text).not.toContain("db-internal");
    // No stack frame such as "app.ts:12:34" in the body.
    expect(text).not.toMatch(/\.ts:\d+:\d+/);
  });
});

describe("request ID", () => {
  it("reuses a plain incoming X-Request-Id", async () => {
    const response = await fetch(test.url("/not-found"), {
      headers: { "X-Request-Id": "abc-123" },
    });

    expect(response.headers.get("x-request-id")).toBe("abc-123");
    expect((await problemOf(response)).requestId).toBe("abc-123");
  });

  it("replaces an incoming ID that could inject text into logs", async () => {
    const response = await fetch(test.url("/not-found"), {
      headers: { "X-Request-Id": "x".repeat(200) },
    });

    expect(response.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe("app", () => {
  it("answers unknown API paths with a 404 problem", async () => {
    const response = await fetch(real.url("/api/v1/does-not-exist"));

    expect(response.status).toBe(404);
    expect(await problemOf(response)).toMatchObject({ code: "NOT_FOUND" });
  });

  it("answers malformed JSON with a 400 problem", async () => {
    const response = await fetch(real.url("/api/v1/sign-up"), {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "http://localhost:5173" },
      body: "{not json",
    });

    expect(response.status).toBe(400);
    expect(await problemOf(response)).toMatchObject({
      code: "VALIDATION_FAILED",
      title: "Malformed request body",
    });
  });
});
