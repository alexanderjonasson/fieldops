import { allowedActions, nextStatus } from "@fieldops/shared";
import { describe, expect, it } from "vitest";
import { generateSeedData, SEED_EMAIL_DOMAIN } from "./seed-data";

const now = new Date("2026-12-08T12:00:00Z");
const data = generateSeedData({ orders: 1000, now });
const roleOf = new Map(data.users.map((user) => [user.id, user.role]));

describe("seed data (FO-056)", () => {
  it("is the same for the same seed, apart from IDs", () => {
    const again = generateSeedData({ orders: 1000, now });
    const shape = (d: typeof data) =>
      d.workOrders.map(({ number, title, status, priority, createdAt }) => ({
        number,
        title,
        status,
        priority,
        createdAt,
      }));
    expect(shape(again)).toEqual(shape(data));
  });

  it("numbers orders from 1001 in the order they were created, never in the future", () => {
    data.workOrders.forEach((order, i) => {
      expect(order.number).toBe(1001 + i);
      if (i > 0) expect(order.createdAt >= data.workOrders[i - 1]!.createdAt).toBe(true);
      for (const event of order.events) expect(event.createdAt <= now).toBe(true);
    });
  });

  it("gives every order a history the status machine allows, ending in its status", () => {
    for (const order of data.workOrders) {
      const [created, ...steps] = order.events;
      expect(created).toMatchObject({ type: "CREATED", toStatus: "NEW" });
      let status = created!.toStatus;
      for (const step of steps) {
        const role = roleOf.get(step.actorId)!;
        const isAssignee = step.actorId === order.assigneeId;
        const action = allowedActions(status, { role, isAssignee }).find(
          (candidate) => nextStatus(status, candidate, { role, isAssignee }) === step.toStatus,
        );
        expect(action, `WO-${order.number}: ${status} → ${step.toStatus} by ${role}`).toBeDefined();
        expect(step.fromStatus).toBe(status);
        status = step.toStatus;
      }
      expect(status).toBe(order.status);
      expect(order.version).toBe(order.events.length - 1);
    }
  });

  it("follows the API's rules for assignees, completion and the checklist", () => {
    for (const order of data.workOrders) {
      if (order.status === "NEW") expect(order.assigneeId).toBeNull();
      if (order.assigneeId) expect(roleOf.get(order.assigneeId)).toBe("technician");
      const completed = order.status === "COMPLETED" || order.status === "INVOICED";
      expect(order.completedAt !== null).toBe(completed);
      if (completed) expect(order.checklist.every((item) => item.doneAt !== null)).toBe(true);
    }
  });

  it("only uses machines of the order's customer, and no archived customers", () => {
    const machineCustomer = new Map(data.machines.map((m) => [m.id, m.customerId]));
    const archived = new Set(data.customers.filter((c) => c.archivedAt).map((c) => c.id));
    for (const order of data.workOrders) {
      if (order.machineId) expect(machineCustomer.get(order.machineId)).toBe(order.customerId);
      expect(archived.has(order.customerId)).toBe(false);
    }
  });

  it("keeps seeded users on their own email domain, so re-seeding can find them", () => {
    expect(data.users.every((user) => user.email.endsWith(SEED_EMAIL_DOMAIN))).toBe(true);
    expect(new Set(data.users.map((user) => user.email)).size).toBe(data.users.length);
  });
});
