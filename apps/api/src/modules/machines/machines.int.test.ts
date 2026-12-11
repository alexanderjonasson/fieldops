import {
  customerSchema,
  machineDetailSchema,
  machineSchema,
  paginatedMachineHistorySchema,
  paginatedMachinesSchema,
  problemDetailsSchema,
  workOrderSchema,
} from "@fieldops/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../db/client";
import { api, resetDatabase, signInAs, signUpOwner, type SignedIn } from "../../test/integration";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

const createCustomer = async (as: SignedIn, name = "Nordic Bakery") =>
  customerSchema.parse((await as.agent.post("/api/v1/customers").send({ name }).expect(201)).body);

const createMachine = async (as: SignedIn, body: Record<string, unknown>) =>
  machineSchema.parse((await as.agent.post("/api/v1/machines").send(body).expect(201)).body);

const listMachines = async (as: SignedIn, query = "") =>
  paginatedMachinesSchema.parse((await as.agent.get(`/api/v1/machines${query}`).expect(200)).body);

const createOrder = async (as: SignedIn, body: Record<string, unknown>) =>
  workOrderSchema.parse((await as.agent.post("/api/v1/work-orders").send(body).expect(201)).body);

const problem = (body: unknown) => problemDetailsSchema.parse(body);
const fieldPaths = (body: unknown) =>
  (problem(body).errors ?? []).map((error) => error.path).sort();

/** An owner with one customer. */
const setup = async () => {
  const owner = await signUpOwner();
  const customer = await createCustomer(owner);
  return { owner, customer };
};

describe("POST /api/v1/machines", () => {
  it("creates a machine with a plain install date and empty fields as null", async () => {
    const { owner, customer } = await setup();

    const machine = await createMachine(owner, {
      customerId: customer.id,
      name: " Oven 2 ",
      model: "Rational iCombi Pro 10",
      serialNumber: "E11SI2203154",
      installedOn: "2022-03-15",
      location: "",
      hourMeter: "2460",
      nextServiceHours: "",
    });

    expect(machine).toMatchObject({
      customer: { id: customer.id, name: "Nordic Bakery" },
      name: "Oven 2",
      model: "Rational iCombi Pro 10",
      serialNumber: "E11SI2203154",
      installedOn: "2022-03-15",
      location: null,
      notes: null,
      hourMeter: 2460,
      nextServiceHours: null,
      lastServiceAt: null,
      archivedAt: null,
    });
  });

  it("returns a field error for a serial number already used in the organization", async () => {
    const { owner, customer } = await setup();
    await createMachine(owner, { customerId: customer.id, name: "Oven 2", serialNumber: "SN-1" });

    const response = await owner.agent
      .post("/api/v1/machines")
      .send({ customerId: customer.id, name: "Oven 3", serialNumber: "SN-1" })
      .expect(400);

    expect(problem(response.body).errors).toEqual([
      { path: "serialNumber", message: "Serial number is already in use" },
    ]);
  });

  it("treats serial numbers that differ only in case as the same (FO-069)", async () => {
    const { owner, customer } = await setup();
    await createMachine(owner, { customerId: customer.id, name: "Oven 2", serialNumber: "SN_1" });
    const inUse = [{ path: "serialNumber", message: "Serial number is already in use" }];

    const created = await owner.agent
      .post("/api/v1/machines")
      .send({ customerId: customer.id, name: "Oven 3", serialNumber: "sn_1" })
      .expect(400);
    expect(problem(created.body).errors).toEqual(inUse);

    // _ is literal, not a wildcard; a machine may change the case of its own serial number.
    const mixer = await createMachine(owner, {
      customerId: customer.id,
      name: "Mixer",
      serialNumber: "SNX1",
    });
    await owner.agent
      .patch(`/api/v1/machines/${mixer.id}`)
      .send({ serialNumber: "snx1" })
      .expect(200);
    const updated = await owner.agent
      .patch(`/api/v1/machines/${mixer.id}`)
      .send({ serialNumber: "Sn_1" })
      .expect(400);
    expect(problem(updated.body).errors).toEqual(inUse);
  });

  it("allows the same serial number in another organization, and many machines without one", async () => {
    const { owner, customer } = await setup();
    const other = await signUpOwner("Other Service AB");
    const otherCustomer = await createCustomer(other);

    await createMachine(owner, { customerId: customer.id, name: "Oven 2", serialNumber: "SN-1" });
    await createMachine(other, {
      customerId: otherCustomer.id,
      name: "Oven",
      serialNumber: "SN-1",
    });
    await createMachine(owner, { customerId: customer.id, name: "Mixer" });
    await createMachine(owner, { customerId: customer.id, name: "Dishwasher", serialNumber: "" });

    expect((await listMachines(owner)).total).toBe(3);
  });

  it("returns field errors per field", async () => {
    const { owner } = await setup();

    const response = await owner.agent
      .post("/api/v1/machines")
      .send({ name: " ", installedOn: "2022-13-40" })
      .expect(400);

    expect(fieldPaths(response.body)).toEqual(["customerId", "installedOn", "name"]);
  });

  it("rejects a customer from another organization like a missing one, and an archived one", async () => {
    const { owner, customer } = await setup();
    const other = await signUpOwner("Other Service AB");
    const theirs = await createCustomer(other, "Their Customer");

    const foreign = await owner.agent
      .post("/api/v1/machines")
      .send({ customerId: theirs.id, name: "Oven" })
      .expect(400);
    expect(problem(foreign.body).errors).toEqual([
      { path: "customerId", message: "Customer not found" },
    ]);

    await prisma.customer.update({ where: { id: customer.id }, data: { archivedAt: new Date() } });
    const archived = await owner.agent
      .post("/api/v1/machines")
      .send({ customerId: customer.id, name: "Oven" })
      .expect(400);
    expect(problem(archived.body).errors?.[0]?.message).toBe("Customer is archived");
  });

  it("does not let technicians create machines, and needs a session", async () => {
    const { owner, customer } = await setup();
    const technician = await signInAs("technician", owner.organizationId);

    await technician.agent
      .post("/api/v1/machines")
      .send({ customerId: customer.id, name: "Oven" })
      .expect(403);
    await api().get("/api/v1/machines").expect(401);
  });
});

describe("GET /api/v1/machines", () => {
  it("searches name, model and serial number, filters by customer and hides archived", async () => {
    const { owner, customer } = await setup();
    const cafe = await createCustomer(owner, "Lund Café");
    await createMachine(owner, { customerId: customer.id, name: "Oven 2", model: "iCombi" });
    await createMachine(owner, { customerId: customer.id, name: "Mixer", serialNumber: "MX-77" });
    const espresso = await createMachine(owner, { customerId: cafe.id, name: "Espresso 1" });
    const old = await createMachine(owner, { customerId: cafe.id, name: "Old grinder" });
    await prisma.machine.update({ where: { id: old.id }, data: { archivedAt: new Date() } });

    const names = async (query: string) =>
      (await listMachines(owner, query)).items.map((m) => m.name);

    expect(await names("")).toEqual(["Espresso 1", "Mixer", "Oven 2"]);
    expect(await names("?q=icombi")).toEqual(["Oven 2"]);
    expect(await names("?q=mx-77")).toEqual(["Mixer"]);
    expect(await names(`?customerId=${cafe.id}`)).toEqual([espresso.name]);
    expect(await names(`?customerId=${cafe.id}&includeArchived=true`)).toEqual([
      "Espresso 1",
      "Old grinder",
    ]);
  });

  it("pages results", async () => {
    const { owner, customer } = await setup();
    for (const name of ["E", "A", "D", "C", "B"]) {
      await createMachine(owner, { customerId: customer.id, name });
    }

    const second = await listMachines(owner, "?page=2&pageSize=2");
    expect(second).toMatchObject({ page: 2, pageSize: 2, total: 5 });
    expect(second.items.map((m) => m.name)).toEqual(["C", "D"]);
  });

  it("lets technicians read machines, and sends customer users to /portal (FO-045)", async () => {
    const { owner, customer } = await setup();
    const machine = await createMachine(owner, { customerId: customer.id, name: "Oven 2" });
    const technician = await signInAs("technician", owner.organizationId);
    const customerUser = await signInAs("customer", owner.organizationId, customer.id);

    expect((await listMachines(technician)).total).toBe(1);
    await customerUser.agent.get("/api/v1/machines").expect(403);
    await customerUser.agent.get(`/api/v1/machines/${machine.id}`).expect(403);
  });
});

describe("GET and PATCH /api/v1/machines/:id", () => {
  it("returns the machine with open order count and last service", async () => {
    const { owner, customer } = await setup();
    const machine = await createMachine(owner, { customerId: customer.id, name: "Oven 2" });
    await createOrder(owner, { customerId: customer.id, machineId: machine.id, title: "Open" });
    const done = await createOrder(owner, {
      customerId: customer.id,
      machineId: machine.id,
      title: "Yearly service",
    });
    const completedAt = new Date("2026-10-02T14:00:00.000Z");
    await prisma.workOrder.update({
      where: { id: done.id },
      data: { status: "COMPLETED", completedAt },
    });

    const response = await owner.agent.get(`/api/v1/machines/${machine.id}`).expect(200);
    expect(machineDetailSchema.parse(response.body)).toMatchObject({
      openOrderCount: 1,
      lastServiceAt: completedAt.toISOString(),
    });
  });

  it("updates only sent fields, clears emptied ones and can move the machine to another customer", async () => {
    const { owner, customer } = await setup();
    const cafe = await createCustomer(owner, "Lund Café");
    const machine = await createMachine(owner, {
      customerId: customer.id,
      name: "Oven 2",
      location: "Kitchen",
      installedOn: "2022-03-15",
    });

    const response = await owner.agent
      .patch(`/api/v1/machines/${machine.id}`)
      .send({ customerId: cafe.id, location: "", installedOn: "" })
      .expect(200);

    expect(machineSchema.parse(response.body)).toMatchObject({
      customer: { id: cafe.id, name: "Lund Café" },
      name: "Oven 2",
      location: null,
      installedOn: null,
    });
  });

  it("returns a field error when an update takes a serial number in use", async () => {
    const { owner, customer } = await setup();
    await createMachine(owner, { customerId: customer.id, name: "Oven 2", serialNumber: "SN-1" });
    const mixer = await createMachine(owner, { customerId: customer.id, name: "Mixer" });

    const response = await owner.agent
      .patch(`/api/v1/machines/${mixer.id}`)
      .send({ serialNumber: "SN-1" })
      .expect(400);
    expect(fieldPaths(response.body)).toEqual(["serialNumber"]);
  });

  it("does not move a machine with work orders to another customer (FO-067)", async () => {
    const { owner, customer } = await setup();
    const other = await createCustomer(owner, "Lund Café");
    const machine = await createMachine(owner, { customerId: customer.id, name: "Oven 2" });
    await createOrder(owner, { customerId: customer.id, machineId: machine.id, title: "Pump" });

    const response = await owner.agent
      .patch(`/api/v1/machines/${machine.id}`)
      .send({ customerId: other.id, name: "Oven 3" })
      .expect(400);
    expect(problem(response.body).errors).toEqual([
      {
        path: "customerId",
        message: "Machine has work orders and cannot move to another customer",
      },
    ]);
    const unchanged = machineSchema.parse(
      (await owner.agent.get(`/api/v1/machines/${machine.id}`).expect(200)).body,
    );
    expect(unchanged).toMatchObject({ name: "Oven 2", customer: { id: customer.id } });

    // Sending its own customer, as the edit panel does, is not a move.
    const renamed = machineSchema.parse(
      (
        await owner.agent
          .patch(`/api/v1/machines/${machine.id}`)
          .send({ customerId: customer.id, name: "Oven 3" })
          .expect(200)
      ).body,
    );
    expect(renamed.name).toBe("Oven 3");
  });

  it("does not let technicians update machines", async () => {
    const { owner, customer } = await setup();
    const machine = await createMachine(owner, { customerId: customer.id, name: "Oven 2" });
    const technician = await signInAs("technician", owner.organizationId);

    await technician.agent.patch(`/api/v1/machines/${machine.id}`).send({ name: "X" }).expect(403);
  });
});

describe("GET /api/v1/machines/:id/history", () => {
  it("lists the machine's work orders newest first, with time and checklist progress", async () => {
    const { owner, customer } = await setup();
    const machine = await createMachine(owner, { customerId: customer.id, name: "Oven 2" });
    const other = await createMachine(owner, { customerId: customer.id, name: "Mixer" });
    const first = await createOrder(owner, {
      customerId: customer.id,
      machineId: machine.id,
      title: "Door seal",
    });
    const second = await createOrder(owner, {
      customerId: customer.id,
      machineId: machine.id,
      title: "Pump leaking",
    });
    await createOrder(owner, { customerId: customer.id, machineId: other.id, title: "Mixer" });
    await createOrder(owner, { customerId: customer.id, title: "No machine" });

    await prisma.checklistItem.createMany({
      data: [
        {
          organizationId: owner.organizationId,
          workOrderId: first.id,
          label: "A",
          doneAt: new Date(),
        },
        { organizationId: owner.organizationId, workOrderId: first.id, label: "B" },
      ],
    });
    await prisma.timeEntry.createMany({
      data: [30, 15].map((minutes) => ({
        organizationId: owner.organizationId,
        workOrderId: first.id,
        userId: owner.userId,
        minutes,
        workedOn: new Date("2026-12-08"),
      })),
    });

    const response = await owner.agent.get(`/api/v1/machines/${machine.id}/history`).expect(200);
    const history = paginatedMachineHistorySchema.parse(response.body);

    expect(history.total).toBe(2);
    expect(history.items.map((item) => item.id)).toEqual([second.id, first.id]);
    expect(history.items[1]).toMatchObject({
      number: first.number,
      title: "Door seal",
      status: "NEW",
      totalMinutes: 45,
      checklist: { done: 1, total: 2 },
    });
  });

  it("shows technicians only their own orders, and customer users get 403 until the portal (FO-045)", async () => {
    const { owner, customer } = await setup();
    const machine = await createMachine(owner, { customerId: customer.id, name: "Oven 2" });
    const technician = await signInAs("technician", owner.organizationId);
    const mine = await createOrder(owner, {
      customerId: customer.id,
      machineId: machine.id,
      title: "Mine",
    });
    await createOrder(owner, { customerId: customer.id, machineId: machine.id, title: "Not mine" });
    await prisma.workOrder.update({
      where: { id: mine.id },
      data: { assigneeId: technician.userId, status: "ASSIGNED" },
    });

    const response = await technician.agent
      .get(`/api/v1/machines/${machine.id}/history`)
      .expect(200);
    expect(paginatedMachineHistorySchema.parse(response.body).items.map((i) => i.title)).toEqual([
      "Mine",
    ]);

    const customerUser = await signInAs("customer", owner.organizationId);
    await customerUser.agent.get(`/api/v1/machines/${machine.id}/history`).expect(403);
  });
});

describe("work orders with a machine", () => {
  it("stores the machine and returns it on the order and in the list", async () => {
    const { owner, customer } = await setup();
    const machine = await createMachine(owner, { customerId: customer.id, name: "Oven 2" });

    const order = await createOrder(owner, {
      customerId: customer.id,
      machineId: machine.id,
      title: "Pump leaking",
    });
    expect(order.machine).toEqual({ id: machine.id, name: "Oven 2" });

    const list = await owner.agent.get("/api/v1/work-orders").expect(200);
    expect((list.body as { items: { machine: unknown }[] }).items[0]?.machine).toEqual({
      id: machine.id,
      name: "Oven 2",
    });
  });

  it("rejects another customer's, another organization's and an archived machine", async () => {
    const { owner, customer } = await setup();
    const cafe = await createCustomer(owner, "Lund Café");
    const cafeMachine = await createMachine(owner, { customerId: cafe.id, name: "Espresso" });
    const other = await signUpOwner("Other Service AB");
    const theirMachine = await createMachine(other, {
      customerId: (await createCustomer(other)).id,
      name: "Oven",
    });
    const archived = await createMachine(owner, { customerId: customer.id, name: "Old" });
    await prisma.machine.update({ where: { id: archived.id }, data: { archivedAt: new Date() } });

    const messageFor = async (machineId: string) => {
      const response = await owner.agent
        .post("/api/v1/work-orders")
        .send({ customerId: customer.id, machineId, title: "Fix" })
        .expect(400);
      return problem(response.body).errors?.[0];
    };

    expect(await messageFor(cafeMachine.id)).toEqual({
      path: "machineId",
      message: "Machine does not belong to this customer",
    });
    expect(await messageFor(theirMachine.id)).toEqual({
      path: "machineId",
      message: "Machine not found",
    });
    expect((await messageFor(archived.id))?.message).toBe("Machine is archived");
  });
});

describe("another organization's machines", () => {
  it("are invisible: list excludes them, get, patch and history return 404", async () => {
    const { owner } = await setup();
    const other = await signUpOwner("Other Service AB");
    const theirs = await createMachine(other, {
      customerId: (await createCustomer(other, "Their Customer")).id,
      name: "Their oven",
    });

    expect((await listMachines(owner)).total).toBe(0);
    expect((await listMachines(owner, "?q=Their")).total).toBe(0);
    await owner.agent.get(`/api/v1/machines/${theirs.id}`).expect(404);
    await owner.agent.get(`/api/v1/machines/${theirs.id}/history`).expect(404);
    await owner.agent.patch(`/api/v1/machines/${theirs.id}`).send({ name: "Taken" }).expect(404);

    const unchanged = await prisma.machine.findUniqueOrThrow({ where: { id: theirs.id } });
    expect(unchanged.name).toBe("Their oven");
  });
});

describe("POST /api/v1/machines/:id/archive and /restore", () => {
  it("hides an archived machine by default and keeps its history", async () => {
    const { owner, customer } = await setup();
    const machine = await createMachine(owner, { customerId: customer.id, name: "Oven 2" });
    const order = await createOrder(owner, {
      customerId: customer.id,
      machineId: machine.id,
      title: "Yearly service",
    });

    const archived = machineSchema.parse(
      (await owner.agent.post(`/api/v1/machines/${machine.id}/archive`).expect(200)).body,
    );
    expect(archived.archivedAt).not.toBeNull();

    expect((await listMachines(owner)).total).toBe(0);
    expect((await listMachines(owner, "?includeArchived=true")).total).toBe(1);
    const history = paginatedMachineHistorySchema.parse(
      (await owner.agent.get(`/api/v1/machines/${machine.id}/history`).expect(200)).body,
    );
    expect(history.items.map((item) => item.id)).toEqual([order.id]);

    const blocked = await owner.agent
      .post("/api/v1/work-orders")
      .send({ customerId: customer.id, machineId: machine.id, title: "New job" })
      .expect(400);
    expect(problem(blocked.body).errors?.[0]?.message).toBe("Machine is archived");
  });

  it("keeps the first archive date, and restore brings the machine back", async () => {
    const { owner, customer } = await setup();
    const { id } = await createMachine(owner, { customerId: customer.id, name: "Oven 2" });

    const first = await owner.agent.post(`/api/v1/machines/${id}/archive`).expect(200);
    const again = await owner.agent.post(`/api/v1/machines/${id}/archive`).expect(200);
    expect(machineSchema.parse(again.body).archivedAt).toBe(
      machineSchema.parse(first.body).archivedAt,
    );

    const restored = await owner.agent.post(`/api/v1/machines/${id}/restore`).expect(200);
    expect(machineSchema.parse(restored.body).archivedAt).toBeNull();
    expect((await listMachines(owner)).items.map((m) => m.id)).toEqual([id]);
  });

  it("restores a machine only while its customer is active", async () => {
    const { owner, customer } = await setup();
    const { id } = await createMachine(owner, { customerId: customer.id, name: "Oven 2" });
    await owner.agent.post(`/api/v1/machines/${id}/archive`).expect(200);
    await owner.agent.post(`/api/v1/customers/${customer.id}/archive`).expect(200);

    const response = await owner.agent.post(`/api/v1/machines/${id}/restore`).expect(400);
    expect(problem(response.body).errors).toEqual([
      { path: "customerId", message: "Customer is archived" },
    ]);

    await owner.agent.post(`/api/v1/customers/${customer.id}/restore`).expect(200);
    await owner.agent.post(`/api/v1/machines/${id}/restore`).expect(200);
  });

  it("does not let technicians archive or restore", async () => {
    const { owner, customer } = await setup();
    const { id } = await createMachine(owner, { customerId: customer.id, name: "Oven 2" });
    const technician = await signInAs("technician", owner.organizationId);

    await technician.agent.post(`/api/v1/machines/${id}/archive`).expect(403);
    await technician.agent.post(`/api/v1/machines/${id}/restore`).expect(403);
  });

  it("returns 404 for another organization's machine and leaves it alone", async () => {
    const { owner } = await setup();
    const other = await signUpOwner("Other Service AB");
    const theirs = await createMachine(other, {
      customerId: (await createCustomer(other, "Their Customer")).id,
      name: "Their oven",
    });

    await owner.agent.post(`/api/v1/machines/${theirs.id}/archive`).expect(404);
    await owner.agent.post(`/api/v1/machines/${theirs.id}/restore`).expect(404);

    const unchanged = await prisma.machine.findUniqueOrThrow({ where: { id: theirs.id } });
    expect(unchanged.archivedAt).toBeNull();
  });
});
