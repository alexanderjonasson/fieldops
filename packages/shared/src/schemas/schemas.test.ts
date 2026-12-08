import { describe, expect, it } from "vitest";
import {
  createCustomerInputSchema,
  customerListQuerySchema,
  updateCustomerInputSchema,
} from "./customers";
import { demoSwitchInputSchema } from "./demo";
import { problemDetailsSchema } from "./problem";
import { memberListQuerySchema } from "./members";
import {
  assignWorkOrderInputSchema,
  createWorkOrderInputSchema,
  transitionWorkOrderInputSchema,
  workOrderEventsSchema,
  workOrderListQuerySchema,
} from "./work-orders";

describe("query schemas", () => {
  it("applies paging and sort defaults", () => {
    expect(workOrderListQuerySchema.parse({})).toEqual({
      page: 1,
      pageSize: 20,
      sort: "-createdAt",
    });
  });

  it("coerces query-string numbers and rejects pageSize over 100", () => {
    expect(customerListQuerySchema.parse({ page: "2" }).page).toBe(2);
    expect(customerListQuerySchema.safeParse({ pageSize: "101" }).success).toBe(false);
  });

  it('parses includeArchived="false" as false', () => {
    expect(customerListQuerySchema.parse({ includeArchived: "false" }).includeArchived).toBe(false);
    expect(customerListQuerySchema.parse({ includeArchived: "true" }).includeArchived).toBe(true);
  });

  it("rejects an unknown status", () => {
    expect(workOrderListQuerySchema.safeParse({ status: "DONE" }).success).toBe(false);
  });
});

describe("input schemas", () => {
  it("trims names and rejects blank ones", () => {
    expect(createCustomerInputSchema.parse({ name: "  Nordic Bakery " }).name).toBe(
      "Nordic Bakery",
    );
    expect(createCustomerInputSchema.safeParse({ name: "   " }).success).toBe(false);
  });

  it("rejects an invalid contact email", () => {
    expect(createCustomerInputSchema.safeParse({ name: "A", contactEmail: "nope" }).success).toBe(
      false,
    );
  });

  it("accepts an empty contact email, so an edit form can clear it", () => {
    expect(createCustomerInputSchema.parse({ name: "A", contactEmail: "" }).contactEmail).toBe("");
    expect(
      updateCustomerInputSchema.parse({ contactEmail: " info@bakery.test " }).contactEmail,
    ).toBe("info@bakery.test");
    const invalid = updateCustomerInputSchema.safeParse({ contactEmail: "nope" });
    expect(invalid.error?.issues[0]).toMatchObject({
      path: ["contactEmail"],
      message: "Invalid email address",
    });
  });

  it("defaults work order priority and description", () => {
    const input = createWorkOrderInputSchema.parse({ customerId: "c1", title: "Pump leaking" });
    expect(input).toMatchObject({ priority: "NORMAL", description: "" });
  });
});

describe("problem details", () => {
  it("accepts a validation problem with field errors", () => {
    const problem = {
      type: "https://fieldops.dev/errors/validation-failed",
      title: "Validation failed",
      status: 400,
      code: "VALIDATION_FAILED",
      errors: [{ path: "title", message: "Title is required" }],
    };
    expect(problemDetailsSchema.parse(problem)).toEqual(problem);
  });
});

describe("assignment and transition inputs", () => {
  it("require a version", () => {
    expect(assignWorkOrderInputSchema.safeParse({ assigneeId: "u-1" }).success).toBe(false);
    expect(transitionWorkOrderInputSchema.safeParse({ action: "start", version: -1 }).success).toBe(
      false,
    );
  });

  it("leaves assignment to its own endpoint", () => {
    expect(transitionWorkOrderInputSchema.safeParse({ action: "assign", version: 0 }).success).toBe(
      false,
    );
    expect(transitionWorkOrderInputSchema.parse({ action: "complete", version: 3 })).toEqual({
      action: "complete",
      version: 3,
    });
  });
});

describe("members and timeline", () => {
  it("filters members by a known role", () => {
    expect(memberListQuerySchema.parse({ role: "technician" })).toMatchObject({
      role: "technician",
      page: 1,
    });
    expect(memberListQuerySchema.safeParse({ role: "boss" }).success).toBe(false);
  });

  it("allows a created event without a previous status", () => {
    const event = {
      id: "e-1",
      type: "CREATED",
      actor: { id: "u-1", name: "Maria" },
      fromStatus: null,
      toStatus: "NEW",
      assignee: null,
      createdAt: "2026-12-05T08:55:00.000Z",
    };
    expect(workOrderEventsSchema.parse({ items: [event] }).items).toEqual([event]);
  });
});

describe("demoSwitchInputSchema", () => {
  it("accepts the three demo roles and nothing else", () => {
    for (const role of ["dispatcher", "technician", "customer"]) {
      expect(demoSwitchInputSchema.safeParse({ role }).success).toBe(true);
    }
    expect(demoSwitchInputSchema.safeParse({ role: "owner" }).success).toBe(false);
  });
});
