import {
  customerSchema,
  machineSchema,
  paginatedPortalMachinesSchema,
  paginatedPortalOrdersSchema,
  portalOrderSchema,
  problemDetailsSchema,
  workOrderSchema,
} from "@fieldops/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../db/client";
import { api, resetDatabase, signInAs, signUpOwner, type SignedIn } from "../../test/integration";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

const createCustomer = async (as: SignedIn, name: string) =>
  customerSchema.parse((await as.agent.post("/api/v1/customers").send({ name }).expect(201)).body);

const createMachine = async (as: SignedIn, body: Record<string, unknown>) =>
  machineSchema.parse((await as.agent.post("/api/v1/machines").send(body).expect(201)).body);

const createOrder = async (as: SignedIn, body: Record<string, unknown>) =>
  workOrderSchema.parse((await as.agent.post("/api/v1/work-orders").send(body).expect(201)).body);

const machinesOf = async (as: SignedIn, query = "") =>
  paginatedPortalMachinesSchema.parse(
    (await as.agent.get(`/api/v1/portal/machines${query}`).expect(200)).body,
  );

const ordersOf = async (as: SignedIn, query = "") =>
  paginatedPortalOrdersSchema.parse(
    (await as.agent.get(`/api/v1/portal/orders${query}`).expect(200)).body,
  );

const codeOf = (body: unknown) => problemDetailsSchema.parse(body).code;

/**
 * An organization with two customers. Ours has a machine with an internal note and serial
 * number, and an order assigned to a technician who logged time with a note.
 */
const setup = async () => {
  const owner = await signUpOwner();
  const ours = await createCustomer(owner, "Nordic Bakery");
  const theirs = await createCustomer(owner, "Other Bakery");
  const technician = await signInAs("technician", owner.organizationId);
  const machine = await createMachine(owner, {
    customerId: ours.id,
    name: "Oven 2",
    model: "iCombi Pro",
    serialNumber: "SECRET-SERIAL",
    notes: "Internal: customer forgets to descale",
  });
  const order = await createOrder(owner, {
    customerId: ours.id,
    machineId: machine.id,
    title: "Display error E12",
    description: "Shows E12 after preheating",
  });
  await owner.agent
    .post(`/api/v1/work-orders/${order.id}/assign`)
    .send({ assigneeId: technician.userId, version: 0 })
    .expect(200);
  await technician.agent
    .post(`/api/v1/work-orders/${order.id}/time-entries`)
    .send({ minutes: 45, note: "Internal: replaced sensor at cost" })
    .expect(201);
  const theirOrder = await createOrder(owner, { customerId: theirs.id, title: "Not yours" });
  const customerUser = await signInAs("customer", owner.organizationId, ours.id);
  return { owner, ours, theirs, technician, machine, order, theirOrder, customerUser };
};

describe("GET /api/v1/portal/machines", () => {
  it("lists only the customer's own active machines, with service figures", async () => {
    const { owner, ours, theirs, machine, customerUser } = await setup();
    await createMachine(owner, { customerId: theirs.id, name: "Not yours" });
    const archived = await createMachine(owner, { customerId: ours.id, name: "Old oven" });
    await owner.agent.post(`/api/v1/machines/${archived.id}/archive`).expect(200);
    const done = await createOrder(owner, {
      customerId: ours.id,
      machineId: machine.id,
      title: "Yearly service",
    });
    const completedAt = new Date("2026-10-02T14:00:00.000Z");
    await prisma.workOrder.update({
      where: { id: done.id },
      data: { status: "INVOICED", completedAt },
    });

    const list = await machinesOf(customerUser);

    expect(list).toEqual({
      items: [
        {
          id: machine.id,
          name: "Oven 2",
          model: "iCombi Pro",
          lastServiceAt: completedAt.toISOString(),
          openOrderCount: 1,
        },
      ],
      page: 1,
      pageSize: 20,
      total: 1,
    });
  });

  it("sorts by name and pages", async () => {
    const { owner, ours, customerUser } = await setup();
    for (const name of ["C", "A", "B"]) await createMachine(owner, { customerId: ours.id, name });

    const second = await machinesOf(customerUser, "?page=2&pageSize=2");

    expect(second).toMatchObject({ page: 2, pageSize: 2, total: 4 });
    expect(second.items.map((machine) => machine.name)).toEqual(["C", "Oven 2"]);
  });
});

describe("GET /api/v1/portal/orders", () => {
  it("lists only the customer's own orders, most recently updated first", async () => {
    const { owner, ours, order, customerUser } = await setup();
    const newer = await createOrder(owner, { customerId: ours.id, title: "Door seal" });

    const list = await ordersOf(customerUser);

    expect(list.total).toBe(2);
    expect(list.items.map((item) => item.id)).toEqual([newer.id, order.id]);
    expect(list.items[1]).toEqual({
      id: order.id,
      number: order.number,
      title: "Display error E12",
      machine: { id: order.machine?.id, name: "Oven 2" },
      status: "SCHEDULED",
      createdAt: order.createdAt,
      updatedAt: expect.any(String) as string,
    });
  });
});

describe("GET /api/v1/portal/orders/:id", () => {
  it("returns the order in customer words, without internal fields", async () => {
    const { order, technician, customerUser } = await setup();

    const response = await customerUser.agent.get(`/api/v1/portal/orders/${order.id}`).expect(200);

    expect(Object.keys(response.body as object).sort()).toEqual(
      Object.keys(portalOrderSchema.shape).sort(),
    );
    expect(portalOrderSchema.parse(response.body)).toMatchObject({
      status: "SCHEDULED",
      description: "Shows E12 after preheating",
      completedAt: null,
    });
    // Nothing internal in any field: technician, time entry notes, machine notes or serial.
    const text = JSON.stringify(response.body);
    for (const secret of [technician.userId, "Test technician", "Internal:", "SECRET-SERIAL"]) {
      expect(text).not.toContain(secret);
    }
  });

  it("says COMPLETED for an invoiced order", async () => {
    const { order, customerUser } = await setup();
    const completedAt = new Date("2026-11-03T09:30:00.000Z");
    await prisma.workOrder.update({
      where: { id: order.id },
      data: { status: "INVOICED", completedAt },
    });

    const body = portalOrderSchema.parse(
      (await customerUser.agent.get(`/api/v1/portal/orders/${order.id}`).expect(200)).body,
    );

    expect(body).toMatchObject({ status: "COMPLETED", completedAt: completedAt.toISOString() });
  });

  it("is 404 for another customer's order and for another organization's", async () => {
    const { theirOrder, customerUser } = await setup();
    const other = await signUpOwner("Theirs AB");
    const otherCustomer = await createCustomer(other, "Their customer");
    const otherOrder = await createOrder(other, { customerId: otherCustomer.id, title: "Theirs" });

    for (const id of [theirOrder.id, otherOrder.id]) {
      const response = await customerUser.agent.get(`/api/v1/portal/orders/${id}`).expect(404);
      expect(codeOf(response.body)).toBe("NOT_FOUND");
    }
  });
});

describe("portal access", () => {
  it("shows nothing to a customer user without a linked customer", async () => {
    const { owner, order } = await setup();
    const unlinked = await signInAs("customer", owner.organizationId);

    expect((await machinesOf(unlinked)).total).toBe(0);
    expect((await ordersOf(unlinked)).total).toBe(0);
    await unlinked.agent.get(`/api/v1/portal/orders/${order.id}`).expect(404);
  });

  it("is 403 for staff, who use the internal pages", async () => {
    const { owner, technician, order } = await setup();

    for (const user of [owner, technician]) {
      for (const path of ["machines", "orders", `orders/${order.id}`]) {
        const response = await user.agent.get(`/api/v1/portal/${path}`).expect(403);
        expect(codeOf(response.body)).toBe("FORBIDDEN");
      }
    }
  });

  it("is 401 without a session", async () => {
    await api().get("/api/v1/portal/orders").expect(401);
  });

  it("is 404 for an id that does not exist", async () => {
    const { customerUser } = await setup();
    await customerUser.agent.get("/api/v1/portal/orders/no-such-order").expect(404);
  });
});

describe("POST /api/v1/portal/orders", () => {
  const request = (as: SignedIn, body: Record<string, unknown>) =>
    as.agent.post("/api/v1/portal/orders").send(body);

  it("creates a NEW order with source CUSTOMER that the dispatcher sees first", async () => {
    const { owner, ours, machine, customerUser } = await setup();

    const response = await request(customerUser, {
      machineId: machine.id,
      title: " Door does not close ",
      description: "Since this morning",
    }).expect(201);

    const created = portalOrderSchema.parse(response.body);
    expect(created).toMatchObject({
      title: "Door does not close",
      description: "Since this morning",
      machine: { id: machine.id, name: "Oven 2" },
      status: "RECEIVED",
      completedAt: null,
    });
    expect(Object.keys(response.body as object).sort()).toEqual(
      Object.keys(portalOrderSchema.shape).sort(),
    );

    const internal = workOrderSchema.parse(
      (await owner.agent.get(`/api/v1/work-orders/${created.id}`).expect(200)).body,
    );
    expect(internal).toMatchObject({
      number: created.number,
      status: "NEW",
      source: "CUSTOMER",
      priority: "NORMAL",
      customer: { id: ours.id },
      assignee: null,
    });
    const list = (await owner.agent.get("/api/v1/work-orders?status=NEW").expect(200)).body as {
      items: { id: string }[];
    };
    expect(list.items[0]?.id).toBe(created.id);
    expect((await ordersOf(customerUser)).items[0]?.id).toBe(created.id);
  });

  it("records who asked in the timeline", async () => {
    const { owner, machine, customerUser } = await setup();
    const created = portalOrderSchema.parse(
      (await request(customerUser, { machineId: machine.id, title: "Noise" }).expect(201)).body,
    );

    const events = (await owner.agent.get(`/api/v1/work-orders/${created.id}/events`).expect(200))
      .body as { items: { type: string; actor: { id: string } }[] };
    expect(events.items.map((event) => [event.type, event.actor.id])).toEqual([
      ["CREATED", customerUser.userId],
    ]);
  });

  it("refuses another customer's machine, another organization's and an archived one", async () => {
    const { owner, theirs, ours, customerUser } = await setup();
    const theirMachine = await createMachine(owner, { customerId: theirs.id, name: "Theirs" });
    const archived = await createMachine(owner, { customerId: ours.id, name: "Old oven" });
    await owner.agent.post(`/api/v1/machines/${archived.id}/archive`).expect(200);
    const other = await signUpOwner("Theirs AB");
    const otherMachine = await createMachine(other, {
      customerId: (await createCustomer(other, "Their customer")).id,
      name: "Elsewhere",
    });

    for (const [machineId, message] of [
      [theirMachine.id, "Machine not found"],
      [otherMachine.id, "Machine not found"],
      [archived.id, "Machine is archived"],
    ] as const) {
      const response = await request(customerUser, { machineId, title: "Help" }).expect(400);
      expect(problemDetailsSchema.parse(response.body).errors).toEqual([
        { path: "machineId", message },
      ]);
    }
    expect(await prisma.workOrder.count({ where: { source: "CUSTOMER" } })).toBe(0);
  });

  it("refuses an archived customer, as the office form does", async () => {
    const { owner, ours, machine, customerUser } = await setup();
    await owner.agent.post(`/api/v1/customers/${ours.id}/archive`).expect(200);

    const response = await request(customerUser, { machineId: machine.id, title: "Help" }).expect(
      400,
    );
    expect(problemDetailsSchema.parse(response.body).errors).toEqual([
      { path: "machineId", message: "Customer is archived" },
    ]);
    expect(await prisma.workOrder.count({ where: { source: "CUSTOMER" } })).toBe(0);
  });

  it("needs a title", async () => {
    const { machine, customerUser } = await setup();
    const response = await request(customerUser, { machineId: machine.id, title: "  " }).expect(
      400,
    );
    expect(problemDetailsSchema.parse(response.body).errors?.map((e) => e.path)).toEqual(["title"]);
  });

  it("refuses staff and a customer user without a linked customer", async () => {
    const { owner, machine } = await setup();
    const unlinked = await signInAs("customer", owner.organizationId);

    await request(owner, { machineId: machine.id, title: "Help" }).expect(403);
    const response = await request(unlinked, { machineId: machine.id, title: "Help" }).expect(400);
    expect(problemDetailsSchema.parse(response.body).errors?.[0]?.path).toBe("machineId");
  });

  it("is still 403 on the internal create endpoint for customer users", async () => {
    const { ours, customerUser } = await setup();
    await customerUser.agent
      .post("/api/v1/work-orders")
      .send({ customerId: ours.id, title: "Help" })
      .expect(403);
  });
});
