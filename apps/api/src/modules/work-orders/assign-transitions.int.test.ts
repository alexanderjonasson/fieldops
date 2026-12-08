import {
  customerSchema,
  problemDetailsSchema,
  workOrderEventsSchema,
  workOrderSchema,
} from "@fieldops/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../db/client";
import { resetDatabase, signInAs, signUpOwner, type SignedIn } from "../../test/integration";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

/** An organization with a dispatcher-capable owner, a technician and one NEW order. */
const setup = async () => {
  const owner = await signUpOwner();
  const technician = await signInAs("technician", owner.organizationId);
  const customer = customerSchema.parse(
    (await owner.agent.post("/api/v1/customers").send({ name: "Nordic Bakery" }).expect(201)).body,
  );
  const order = workOrderSchema.parse(
    (
      await owner.agent
        .post("/api/v1/work-orders")
        .send({ customerId: customer.id, title: "Oven not heating" })
        .expect(201)
    ).body,
  );
  return { owner, technician, order };
};

const assign = (as: SignedIn, id: string, body: Record<string, unknown>) =>
  as.agent.post(`/api/v1/work-orders/${id}/assign`).send(body);

const transition = (as: SignedIn, id: string, action: string, version: number) =>
  as.agent.post(`/api/v1/work-orders/${id}/transitions`).send({ action, version });

const orderOf = (body: unknown) => workOrderSchema.parse(body);
const codeOf = (body: unknown) => problemDetailsSchema.parse(body).code;

const eventsOf = (workOrderId: string) =>
  prisma.workOrderEvent.findMany({ where: { workOrderId }, orderBy: { createdAt: "asc" } });

describe("POST /api/v1/work-orders/:id/assign", () => {
  it("assigns a technician, moves NEW to ASSIGNED and logs the event", async () => {
    const { owner, technician, order } = await setup();

    const response = await assign(owner, order.id, {
      assigneeId: technician.userId,
      version: 0,
    }).expect(200);

    expect(orderOf(response.body)).toMatchObject({
      status: "ASSIGNED",
      version: 1,
      assignee: { id: technician.userId, name: "Test technician" },
    });
    expect((await eventsOf(order.id)).find((event) => event.type === "ASSIGNED")).toMatchObject({
      type: "ASSIGNED",
      actorId: owner.userId,
      fromStatus: "NEW",
      toStatus: "ASSIGNED",
      assigneeId: technician.userId,
    });
  });

  it("only accepts technicians in the same organization", async () => {
    const { owner, order } = await setup();
    const dispatcher = await signInAs("dispatcher", owner.organizationId);
    const other = await signUpOwner("Theirs AB");
    const theirTechnician = await signInAs("technician", other.organizationId);

    for (const assigneeId of [dispatcher.userId, theirTechnician.userId, "no-such-user"]) {
      const response = await assign(owner, order.id, { assigneeId, version: 0 }).expect(400);
      expect(problemDetailsSchema.parse(response.body).errors?.[0]?.path).toBe("assigneeId");
    }
    expect((await prisma.workOrder.findUniqueOrThrow({ where: { id: order.id } })).version).toBe(0);
  });

  it("keeps the status when reassigning an order in progress", async () => {
    const { owner, technician, order } = await setup();
    const second = await signInAs("technician", owner.organizationId);
    await assign(owner, order.id, { assigneeId: technician.userId, version: 0 }).expect(200);
    await transition(technician, order.id, "start", 1).expect(200);

    const response = await assign(owner, order.id, {
      assigneeId: second.userId,
      version: 2,
    }).expect(200);

    expect(orderOf(response.body)).toMatchObject({
      status: "IN_PROGRESS",
      assignee: { id: second.userId },
    });
  });

  it("refuses to assign a cancelled order", async () => {
    const { owner, technician, order } = await setup();
    await transition(owner, order.id, "cancel", 0).expect(200);

    const response = await assign(owner, order.id, {
      assigneeId: technician.userId,
      version: 1,
    }).expect(409);
    expect(codeOf(response.body)).toBe("INVALID_TRANSITION");
  });

  it("rejects a stale version and changes nothing", async () => {
    const { owner, technician, order } = await setup();
    await transition(owner, order.id, "cancel", 0).expect(200);

    const response = await assign(owner, order.id, {
      assigneeId: technician.userId,
      version: 0,
    }).expect(409);

    expect(codeOf(response.body)).toBe("VERSION_CONFLICT");
    expect(await eventsOf(order.id)).toHaveLength(2);
  });

  it("does not let technicians assign", async () => {
    const { technician, order } = await setup();
    const response = await assign(technician, order.id, {
      assigneeId: technician.userId,
      version: 0,
    }).expect(403);
    expect(codeOf(response.body)).toBe("FORBIDDEN");
  });
});

describe("POST /api/v1/work-orders/:id/transitions", () => {
  it("runs the field work as the assigned technician and invoices from the office", async () => {
    const { owner, technician, order } = await setup();
    await assign(owner, order.id, { assigneeId: technician.userId, version: 0 }).expect(200);

    await transition(technician, order.id, "start", 1).expect(200);
    await transition(technician, order.id, "waitForParts", 2).expect(200);
    await transition(technician, order.id, "resume", 3).expect(200);
    const completed = orderOf((await transition(technician, order.id, "complete", 4)).body);
    expect(completed).toMatchObject({ status: "COMPLETED", version: 5 });
    expect(completed.completedAt).not.toBeNull();

    const invoiced = orderOf((await transition(owner, order.id, "invoice", 5).expect(200)).body);
    expect(invoiced.status).toBe("INVOICED");

    // Events in one request can share a millisecond, so compare as a set, not by order.
    const events = await eventsOf(order.id);
    expect(events.map((event) => event.toStatus).sort()).toEqual([
      "ASSIGNED",
      "COMPLETED",
      "INVOICED",
      "IN_PROGRESS",
      "IN_PROGRESS",
      "NEW",
      "WAITING_FOR_PARTS",
    ]);
  });

  it("rejects a transition the status machine does not allow", async () => {
    const { owner, order } = await setup();

    const response = await transition(owner, order.id, "complete", 0).expect(409);

    expect(codeOf(response.body)).toBe("INVALID_TRANSITION");
    expect(await eventsOf(order.id)).toHaveLength(1);
  });

  it("does not let a technician cancel their own order", async () => {
    const { owner, technician, order } = await setup();
    await assign(owner, order.id, { assigneeId: technician.userId, version: 0 }).expect(200);

    const response = await transition(technician, order.id, "cancel", 1).expect(409);
    expect(codeOf(response.body)).toBe("INVALID_TRANSITION");
  });

  it("lets exactly one of two simultaneous changes win", async () => {
    const { owner, order } = await setup();

    const responses = await Promise.all([
      transition(owner, order.id, "cancel", 0),
      transition(owner, order.id, "cancel", 0),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    expect(await eventsOf(order.id)).toHaveLength(2);
  });

  it("hides orders a technician is not assigned to", async () => {
    const { owner, technician, order } = await setup();
    await assign(owner, order.id, {
      assigneeId: (await signInAs("technician", owner.organizationId)).userId,
      version: 0,
    }).expect(200);

    expect(codeOf((await transition(technician, order.id, "start", 1).expect(404)).body)).toBe(
      "NOT_FOUND",
    );
    await technician.agent.get(`/api/v1/work-orders/${order.id}`).expect(404);
  });

  it("does not let customer users change status", async () => {
    const { owner, order } = await setup();
    const customerUser = await signInAs("customer", owner.organizationId);
    await transition(customerUser, order.id, "cancel", 0).expect(403);
  });

  it("leaves assignment to the assign endpoint", async () => {
    const { owner, order } = await setup();
    await transition(owner, order.id, "assign", 0).expect(400);
  });
});

describe("GET /api/v1/work-orders/:id", () => {
  it("returns the order with its version, and 404 to another organization", async () => {
    const { owner, order } = await setup();
    const other = await signUpOwner("Theirs AB");

    const response = await owner.agent.get(`/api/v1/work-orders/${order.id}`).expect(200);
    expect(orderOf(response.body)).toMatchObject({ id: order.id, version: 0, status: "NEW" });

    await other.agent.get(`/api/v1/work-orders/${order.id}`).expect(404);
    await transition(other, order.id, "cancel", 0).expect(404);
  });
});

describe("GET /api/v1/work-orders/:id/events", () => {
  it("returns the timeline with actor and assignee, newest first", async () => {
    const { owner, technician, order } = await setup();
    await assign(owner, order.id, { assigneeId: technician.userId, version: 0 }).expect(200);
    await transition(technician, order.id, "start", 1).expect(200);

    const response = await technician.agent
      .get(`/api/v1/work-orders/${order.id}/events`)
      .expect(200);
    const { items } = workOrderEventsSchema.parse(response.body);

    expect(items).toHaveLength(3);
    expect(items.map((event) => event.createdAt)).toEqual(
      items
        .map((event) => event.createdAt)
        .sort()
        .reverse(),
    );
    expect(items.find((event) => event.type === "CREATED")).toMatchObject({
      actor: { id: owner.userId, name: "Test Owner" },
      fromStatus: null,
      toStatus: "NEW",
    });
    expect(items.find((event) => event.type === "ASSIGNED")).toMatchObject({
      assignee: { id: technician.userId, name: "Test technician" },
    });
    expect(items.find((event) => event.type === "STATUS_CHANGED")).toMatchObject({
      actor: { id: technician.userId },
      fromStatus: "ASSIGNED",
      toStatus: "IN_PROGRESS",
    });
  });

  it("is 404 outside the actor's scope", async () => {
    const { technician, order } = await setup();
    const other = await signUpOwner("Theirs AB");

    await other.agent.get(`/api/v1/work-orders/${order.id}/events`).expect(404);
    // Not assigned to this technician yet.
    await technician.agent.get(`/api/v1/work-orders/${order.id}/events`).expect(404);
  });
});
