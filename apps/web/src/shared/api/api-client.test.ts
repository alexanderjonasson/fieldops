import { meResponseSchema } from "@fieldops/shared";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { apiClient } from "./api-client";
import { ApiError } from "./api-error";
import { createQueryClient } from "./query-client";
import { handlers } from "../../mocks/handlers";

const server = setupServer(...handlers);

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const problem = (status: number, code: string, extra: object = {}) =>
  HttpResponse.json(
    { type: "about:blank", title: "Problem", status, code, ...extra },
    { status, headers: { "Content-Type": "application/problem+json" } },
  );

describe("apiClient", () => {
  it("returns the parsed body on success", async () => {
    const me = await apiClient("/me", { schema: meResponseSchema });

    expect(me.role).toBe("dispatcher");
  });

  it("turns problem+json into an ApiError with code and field errors", async () => {
    server.use(
      http.post("*/api/v1/customers", () =>
        problem(400, "VALIDATION_FAILED", {
          errors: [{ path: "name", message: "Name is required" }],
        }),
      ),
    );

    const error = await apiClient("/customers", { method: "POST", body: {} }).catch(
      (e: unknown) => e,
    );

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 400,
      code: "VALIDATION_FAILED",
      fieldErrors: [{ path: "name", message: "Name is required" }],
    });
  });

  it("turns a non-problem error page into an INTERNAL ApiError", async () => {
    server.use(http.get("*/api/v1/me", () => new HttpResponse("Bad gateway", { status: 502 })));

    await expect(apiClient("/me")).rejects.toMatchObject({ status: 502, code: "INTERNAL" });
  });

  it("throws when the response does not match the contract", async () => {
    server.use(http.get("*/api/v1/me", () => HttpResponse.json({ unexpected: true })));

    await expect(apiClient("/me", { schema: meResponseSchema })).rejects.toThrow();
  });
});

describe("query client retry", () => {
  const retry = createQueryClient().getDefaultOptions().queries?.retry;
  const apiError = (status: number) =>
    new ApiError({ type: "about:blank", title: "x", status, code: "INTERNAL" });

  it("does not retry 4xx but retries 5xx and network errors", () => {
    if (typeof retry !== "function") throw new Error("retry should be a function");
    expect(retry(0, apiError(404))).toBe(false);
    expect(retry(0, apiError(503))).toBe(true);
    expect(retry(0, new TypeError("Failed to fetch"))).toBe(true);
    expect(retry(2, apiError(503))).toBe(false);
  });
});
