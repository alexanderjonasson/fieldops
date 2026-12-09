import { describe, expect, it } from "vitest";
import { errorCodeSchema, updateMemberInputSchema } from "../index";

describe("update member input", () => {
  it("accepts the staff roles", () => {
    for (const role of ["owner", "admin", "dispatcher", "technician"]) {
      expect(updateMemberInputSchema.parse({ role })).toEqual({ role });
    }
  });

  it("does not make anyone a customer", () => {
    expect(updateMemberInputSchema.safeParse({ role: "customer" }).success).toBe(false);
    expect(updateMemberInputSchema.safeParse({}).success).toBe(false);
  });

  it("has an error code for the last owner", () => {
    expect(errorCodeSchema.parse("LAST_OWNER")).toBe("LAST_OWNER");
  });
});
