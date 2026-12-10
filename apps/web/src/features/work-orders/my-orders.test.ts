import type { WorkOrderSummary } from "@fieldops/shared";
import { describe, expect, it } from "vitest";
import { myOrdersFor } from "./my-orders";

const order = (id: string, patch: Partial<WorkOrderSummary>): WorkOrderSummary => ({
  id,
  number: id,
  title: id,
  status: "ASSIGNED",
  priority: "NORMAL",
  customer: { id: "c-1", name: "Nordic Bakery", address: null },
  machine: null,
  assignee: null,
  scheduledFor: null,
  createdAt: "2026-12-01T08:00:00.000Z",
  ...patch,
});

describe("myOrdersFor", () => {
  it("sorts active orders by status, then priority, then date", () => {
    const orders = [
      order("waiting", { status: "WAITING_FOR_PARTS", priority: "URGENT" }),
      order("assigned-later", { scheduledFor: "2026-12-10T08:00:00.000Z" }),
      order("assigned-urgent", { priority: "URGENT" }),
      order("assigned-sooner", { scheduledFor: "2026-12-09T08:00:00.000Z" }),
      order("in-progress", { status: "IN_PROGRESS", priority: "LOW" }),
      order("done", { status: "COMPLETED" }),
      order("cancelled", { status: "CANCELLED" }),
    ];

    expect(myOrdersFor(orders, "active").map((o) => o.id)).toEqual([
      "in-progress",
      "assigned-urgent",
      "assigned-sooner",
      "assigned-later",
      "waiting",
    ]);
  });

  it("lists completed and invoiced orders newest first", () => {
    const orders = [
      order("old", { status: "INVOICED", createdAt: "2026-11-01T08:00:00.000Z" }),
      order("new", { status: "COMPLETED", createdAt: "2026-12-01T08:00:00.000Z" }),
      order("active", { status: "IN_PROGRESS" }),
    ];

    expect(myOrdersFor(orders, "completed").map((o) => o.id)).toEqual(["new", "old"]);
  });
});
