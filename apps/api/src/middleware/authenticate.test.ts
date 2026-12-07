import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app } from "../app";

const server = app.listen(0);
let baseUrl = "";

beforeAll(() => {
  const { port } = server.address() as AddressInfo;
  baseUrl = `http://localhost:${port}`;
});

afterAll(() => {
  server.close();
});

describe("authenticate", () => {
  it("answers 401 problem+json without a session cookie", async () => {
    const response = await fetch(`${baseUrl}/api/v1/me`);

    expect(response.status).toBe(401);
    expect(response.headers.get("content-type")).toContain("application/problem+json");
    expect(await response.json()).toMatchObject({ status: 401, code: "UNAUTHENTICATED" });
  });
});

describe("POST /api/v1/sign-up", () => {
  it("answers 403 for an untrusted or missing origin", async () => {
    const send = (headers: Record<string, string>) =>
      fetch(`${baseUrl}/api/v1/sign-up`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: "{}",
      });

    expect((await send({ Origin: "https://evil.example" })).status).toBe(403);
    expect((await send({})).status).toBe(403);
  });

  it("answers 400 with field errors for invalid input", async () => {
    const response = await fetch(`${baseUrl}/api/v1/sign-up`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "http://localhost:5173" },
      body: JSON.stringify({ name: "", email: "nope", password: "short" }),
    });
    const body = (await response.json()) as { code: string; errors: { path: string }[] };

    expect(response.status).toBe(400);
    expect(body.code).toBe("VALIDATION_FAILED");
    expect(body.errors.map((error) => error.path).sort()).toEqual(
      ["email", "name", "organizationName", "password"].sort(),
    );
  });
});
