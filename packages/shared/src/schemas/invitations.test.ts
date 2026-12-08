import { describe, expect, it } from "vitest";
import {
  createInvitationInputSchema,
  invitationPreviewSchema,
  invitationSignUpInputSchema,
  memberSchema,
} from "../index";

const messages = (result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) => result.error?.issues.map((issue) => [issue.path.join("."), issue.message]) ?? [];

describe("create invitation input", () => {
  it("trims and lowercases the email", () => {
    expect(
      createInvitationInputSchema.parse({ email: "  Ali@Service.Example ", role: "technician" }),
    ).toEqual({ email: "ali@service.example", role: "technician" });
  });

  it("needs a customer for role customer, and only then", () => {
    expect(
      messages(
        createInvitationInputSchema.safeParse({ email: "jonas@bakery.example", role: "customer" }),
      ),
    ).toEqual([["customerId", "Choose the customer this user belongs to"]]);
    expect(
      createInvitationInputSchema.parse({
        email: "jonas@bakery.example",
        role: "customer",
        customerId: "c-1",
      }).customerId,
    ).toBe("c-1");
    expect(
      messages(
        createInvitationInputSchema.safeParse({
          email: "sara@service.example",
          role: "technician",
          customerId: "c-1",
        }),
      ),
    ).toEqual([["customerId", "Only customer users belong to a customer"]]);
  });

  it("rejects a bad email and an unknown role", () => {
    const result = createInvitationInputSchema.safeParse({ email: "nope", role: "boss" });
    expect(
      messages(result)
        .map(([path]) => path)
        .sort(),
    ).toEqual(["email", "role"]);
  });
});

describe("invitation sign-up input", () => {
  it("needs a name and a password of at least 8 characters", () => {
    expect(
      messages(invitationSignUpInputSchema.safeParse({ name: " ", password: "short" })),
    ).toEqual([
      ["name", "Name is required"],
      ["password", "At least 8 characters"],
    ]);
  });
});

describe("invitation responses", () => {
  it("parses a preview and a member with a customer", () => {
    expect(
      invitationPreviewSchema.parse({
        id: "inv-1",
        organizationName: "Nordic Service AB",
        email: "ali@service.example",
        role: "technician",
        customerName: null,
        status: "expired",
      }).status,
    ).toBe("expired");
    expect(
      memberSchema.parse({
        id: "m1",
        userId: "u1",
        name: "Jonas B.",
        email: "jonas@bakery.example",
        role: "customer",
        customer: { id: "c-1", name: "Nordic Bakery" },
      }).customer?.name,
    ).toBe("Nordic Bakery");
  });
});
