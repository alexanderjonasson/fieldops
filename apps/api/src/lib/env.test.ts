import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";

const valid = {
  DATABASE_URL: "postgresql://user:pass@localhost:5432/db",
  BETTER_AUTH_SECRET: "a-secret-that-is-at-least-32-chars-long",
  BETTER_AUTH_URL: "http://localhost:3000",
  WEB_ORIGIN: "http://localhost:5173",
};

describe("parseEnv", () => {
  it("applies defaults for PORT and NODE_ENV", () => {
    expect(parseEnv(valid)).toMatchObject({ PORT: 3000, NODE_ENV: "development" });
  });

  it("names missing and invalid variables without printing values", () => {
    const parse = () =>
      parseEnv({ ...valid, BETTER_AUTH_SECRET: "too-short", WEB_ORIGIN: undefined });

    expect(parse).toThrow(/BETTER_AUTH_SECRET: must be at least 32 characters/);
    expect(parse).toThrow(/WEB_ORIGIN/);
    expect(parse).not.toThrow(/too-short/);
  });
});
