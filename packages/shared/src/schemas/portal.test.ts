import { describe, expect, it } from "vitest";
import {
  createServiceRequestInputSchema,
  portalOrderSchema,
  toPortalStatus,
  workOrderStatusSchema,
} from "../index";

describe("toPortalStatus", () => {
  it("words every status for customers, with INVOICED still completed", () => {
    expect(
      Object.fromEntries(workOrderStatusSchema.options.map((s) => [s, toPortalStatus(s)])),
    ).toEqual({
      NEW: "RECEIVED",
      ASSIGNED: "SCHEDULED",
      IN_PROGRESS: "IN_PROGRESS",
      WAITING_FOR_PARTS: "WAITING_FOR_PARTS",
      COMPLETED: "COMPLETED",
      INVOICED: "COMPLETED",
      CANCELLED: "CANCELLED",
    });
  });
});

describe("portalOrderSchema", () => {
  it("drops staff-only fields, so the API can parse a full order through it", () => {
    const order = portalOrderSchema.parse({
      id: "wo-1",
      number: "WO-1004",
      title: "Pump leaking oil",
      machine: { id: "m-1", name: "Oven 2" },
      status: "RECEIVED",
      description: "Puddle under the oven",
      createdAt: "2026-12-07T08:00:00.000Z",
      updatedAt: "2026-12-07T08:00:00.000Z",
      completedAt: null,
      assignee: { id: "u-ali", name: "Ali K." },
      priority: "HIGH",
      version: 3,
    });
    expect(Object.keys(order).sort()).toEqual([
      "completedAt",
      "createdAt",
      "description",
      "id",
      "machine",
      "number",
      "status",
      "title",
      "updatedAt",
    ]);
  });
});

describe("createServiceRequestInputSchema", () => {
  it("needs a machine and a title, and defaults the description", () => {
    expect(createServiceRequestInputSchema.parse({ machineId: "m-1", title: " Leak " })).toEqual({
      machineId: "m-1",
      title: "Leak",
      description: "",
    });
    const result = createServiceRequestInputSchema.safeParse({ title: "  " });
    expect(result.error?.issues.map((issue) => issue.path.join("."))).toEqual([
      "machineId",
      "title",
    ]);
  });
});
