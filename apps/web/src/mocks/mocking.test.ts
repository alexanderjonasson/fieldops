import { describe, expect, it } from "vitest";
import { shouldMock } from "./mocking";

const env = { mode: "production", apiMocking: undefined, vercelEnv: "" };

describe("shouldMock", () => {
  it("mocks on Vercel preview deployments", () => {
    expect(shouldMock({ ...env, vercelEnv: "preview" })).toBe(true);
  });

  it("never mocks a Vercel production build", () => {
    expect(shouldMock({ ...env, vercelEnv: "production" })).toBe(false);
    expect(shouldMock({ mode: "mock", apiMocking: "true", vercelEnv: "production" })).toBe(false);
  });

  it("mocks locally in mock mode or with VITE_API_MOCKING=true", () => {
    expect(shouldMock({ ...env, mode: "mock" })).toBe(true);
    expect(shouldMock({ ...env, apiMocking: "true" })).toBe(true);
  });

  it("does not mock a normal local build", () => {
    expect(shouldMock(env)).toBe(false);
    expect(shouldMock({ ...env, mode: "development" })).toBe(false);
  });
});
