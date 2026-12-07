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

  it("only lets owners and admins invite members", () => {
    expect(roles.admin.authorize({ invitation: ["create"] }).success).toBe(true);
    expect(roles.dispatcher.authorize({ invitation: ["create"] }).success).toBe(false);
  });
});
