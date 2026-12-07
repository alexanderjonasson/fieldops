import { describe, expect, it } from "vitest";
import { redirectTarget, signInPath } from "./redirect-target";

const target = (query: string) => redirectTarget(new URLSearchParams(query));

describe("redirectTarget", () => {
  it("keeps an in-app path with its query", () => {
    expect(target("redirect=%2Forders%3Fstatus%3DNEW")).toBe("/orders?status=NEW");
  });

  it.each(["https://evil.example", "//evil.example", "/\\evil.example", "orders", ""])(
    "rejects %j so sign-in cannot send the user to another site",
    (value) => {
      expect(target(`redirect=${encodeURIComponent(value)}`)).toBeNull();
    },
  );

  it("round-trips with signInPath", () => {
    const url = new URL(signInPath("/customers?q=acme"), "http://localhost");
    expect(url.pathname).toBe("/sign-in");
    expect(redirectTarget(url.searchParams)).toBe("/customers?q=acme");
    expect(signInPath("/")).toBe("/sign-in");
  });
});
