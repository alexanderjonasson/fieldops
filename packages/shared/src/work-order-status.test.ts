import { describe, expect, it } from "vitest";
import type { Role } from "./schemas/me";
import { roleSchema } from "./schemas/me";
import type { WorkOrderStatus } from "./schemas/work-orders";
import { workOrderStatusSchema } from "./schemas/work-orders";
import type { WorkOrderAction, WorkOrderActor } from "./work-order-status";
import { allowedActions, nextStatus, workOrderActionSchema } from "./work-order-status";

// The spec, written out by hand and independently of the implementation:
// status → action → resulting status. Anything not listed is not allowed.
const office: Partial<Record<WorkOrderStatus, Partial<Record<WorkOrderAction, WorkOrderStatus>>>> =
  {
    NEW: { assign: "ASSIGNED", cancel: "CANCELLED" },
    ASSIGNED: { start: "IN_PROGRESS", cancel: "CANCELLED" },
    IN_PROGRESS: { waitForParts: "WAITING_FOR_PARTS", complete: "COMPLETED" },
    WAITING_FOR_PARTS: { resume: "IN_PROGRESS", complete: "COMPLETED" },
    COMPLETED: { invoice: "INVOICED" },
  };

// The assigned technician does the field work, never the office steps (assign, invoice, cancel).
const assignedTechnician: typeof office = {
  ASSIGNED: { start: "IN_PROGRESS" },
  IN_PROGRESS: { waitForParts: "WAITING_FOR_PARTS", complete: "COMPLETED" },
  WAITING_FOR_PARTS: { resume: "IN_PROGRESS", complete: "COMPLETED" },
};

const expectedFor = ({ role, isAssignee }: WorkOrderActor): typeof office => {
  switch (role) {
    case "owner":
    case "admin":
    case "dispatcher":
      return office;
    case "technician":
      return isAssignee ? assignedTechnician : {};
    case "customer":
      return {};
  }
};

const actors = roleSchema.options.flatMap((role: Role) =>
  [true, false].map((isAssignee) => ({ role, isAssignee })),
);

describe("work order status machine", () => {
  // 7 statuses × 7 actions × 5 roles × assignee or not = 490 cases.
  describe.each(actors)("$role (assignee: $isAssignee)", (actor) => {
    const expected = expectedFor(actor);

    it.each(workOrderStatusSchema.options)("from %s", (status) => {
      for (const action of workOrderActionSchema.options) {
        expect(nextStatus(status, action, actor), `${status} + ${action}`).toBe(
          expected[status]?.[action] ?? null,
        );
      }
      expect(allowedActions(status, actor)).toEqual(Object.keys(expected[status] ?? {}));
    });
  });

  it("has no way out of INVOICED or CANCELLED for anyone", () => {
    for (const actor of actors) {
      expect(allowedActions("INVOICED", actor)).toEqual([]);
      expect(allowedActions("CANCELLED", actor)).toEqual([]);
    }
  });

  it("rejects unknown actions at the API boundary", () => {
    expect(workOrderActionSchema.safeParse("reopen").success).toBe(false);
  });
});
