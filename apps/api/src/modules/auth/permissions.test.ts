import { describe, expect, it } from "vitest";
import { roles } from "./permissions";

describe("role permissions", () => {
  it("lets dispatchers assign work orders", () => {
    expect(roles.dispatcher.authorize({ workOrder: ["assign"] }).success).toBe(true);
  });

  it("does not let technicians assign or create work orders", () => {
    expect(roles.technician.authorize({ workOrder: ["assign"] }).success).toBe(false);
    expect(roles.technician.authorize({ workOrder: ["create"] }).success).toBe(false);
  });

  it("lets customers create requests but not edit customers", () => {
    expect(roles.customer.authorize({ workOrder: ["create"] }).success).toBe(true);
    expect(roles.customer.authorize({ customer: ["update"] }).success).toBe(false);
  });

  it("sends customers to the portal instead of the internal machine and order reads", () => {
    expect(roles.customer.authorize({ workOrder: ["read"] }).success).toBe(false);
    expect(roles.customer.authorize({ machine: ["read"] }).success).toBe(false);
  });

  it("only lets owners and admins invite members", () => {
    expect(roles.admin.authorize({ invitation: ["create"] }).success).toBe(true);
    expect(roles.dispatcher.authorize({ invitation: ["create"] }).success).toBe(false);
  });
});

describe("member permissions", () => {
  it("lets owners, admins and dispatchers list members, and nobody else", () => {
    for (const role of ["owner", "admin", "dispatcher"] as const) {
      expect(roles[role].authorize({ member: ["read"] }).success).toBe(true);
    }
    for (const role of ["technician", "customer"] as const) {
      expect(roles[role].authorize({ member: ["read"] }).success).toBe(false);
    }
  });

  it("keeps Better Auth's member actions for owners and admins only", () => {
    expect(roles.owner.authorize({ member: ["delete"] }).success).toBe(true);
    expect(roles.admin.authorize({ member: ["update"] }).success).toBe(true);
    expect(roles.dispatcher.authorize({ member: ["update"] }).success).toBe(false);
  });
});
