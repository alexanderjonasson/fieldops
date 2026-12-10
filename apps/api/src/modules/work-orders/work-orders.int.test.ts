import {
  customerSchema,
  paginatedWorkOrdersSchema,
  problemDetailsSchema,
  workOrderSchema,
} from "@fieldops/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../db/client";
import { api, resetDatabase, signInAs, signUpOwner, type SignedIn } from "../../test/integration";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

const createCustomer = async (as: SignedIn, name = "Nordic Bakery") => {
  const response = await as.agent.post("/api/v1/customers").send({ name }).expect(201);
  return customerSchema.parse(response.body);
};

const createOrder = async (as: SignedIn, body: Record<string, unknown>) => {
  const response = await as.agent.post("/api/v1/work-orders").send(body).expect(201);
  return workOrderSchema.parse(response.body);
};

const listOrders = async (as: SignedIn, query = "") => {
  const response = await as.agent.get(`/api/v1/work-orders${query}`).expect(200);
  return paginatedWorkOrdersSchema.parse(response.body);
};

const problemOf = (body: unknown) => problemDetailsSchema.parse(body);

describe("POST /api/v1/work-orders", () => {
  it("creates a NEW order with the first number, defaults and a CREATED event", async () => {
    const owner = await signUpOwner();
    const customer = await createCustomer(owner);

    const order = await createOrder(owner, {
      customerId: customer.id,
      title: "  Pump leaking oil ",
      scheduledFor: "2026-12-10T08:30:00.000Z",
    });

    expect(order).toMatchObject({
      number: "WO-1001",
      title: "Pump leaking oil",
      description: "",
      status: "NEW",
      priority: "NORMAL",
      source: "INTERNAL",
      customer: { id: customer.id, name: "Nordic Bakery" },
      machine: null,
      assignee: null,
      scheduledFor: "2026-12-10T08:30:00.000Z",
      version: 0,
      completedAt: null,
    });
    const events = await prisma.workOrderEvent.findMany({ where: { workOrderId: order.id } });
    expect(events).toMatchObject([{ type: "CREATED", toStatus: "NEW", actorId: owner.userId }]);
  });

  it("gives unique, gap-free numbers to orders created at the same time", async () => {
    const owner = await signUpOwner();
    const customer = await createCustomer(owner);

    const orders = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        createOrder(owner, { customerId: customer.id, title: `Order ${i}` }),
      ),
    );

    expect(orders.map((order) => order.number).sort()).toEqual(
      Array.from({ length: 10 }, (_, i) => `WO-${1001 + i}`),
    );
  });

  it("numbers each organization from WO-1001", async () => {
    const first = await signUpOwner("First AB");
    const second = await signUpOwner("Second AB");
    await createOrder(first, { customerId: (await createCustomer(first)).id, title: "A" });

    const order = await createOrder(second, {
      customerId: (await createCustomer(second)).id,
      title: "B",
    });
    expect(order.number).toBe("WO-1001");
  });

  it("treats another organization's customer as not found", async () => {
    const owner = await signUpOwner("Ours AB");
    const other = await signUpOwner("Theirs AB");
    const theirCustomer = await createCustomer(other);

    const response = await owner.agent
      .post("/api/v1/work-orders")
      .send({ customerId: theirCustomer.id, title: "Sneaky" })
      .expect(400);

    expect(problemOf(response.body).errors).toEqual([
      { path: "customerId", message: "Customer not found" },
    ]);
    expect(await prisma.workOrder.count()).toBe(0);
  });

  it("returns a validation error per field", async () => {
    const owner = await signUpOwner();

    const response = await owner.agent
      .post("/api/v1/work-orders")
      .send({ title: " ", priority: "SOON" })
      .expect(400);

    const problem = problemOf(response.body);
    expect(problem.code).toBe("VALIDATION_FAILED");
    expect(problem.errors?.map((error) => error.path).sort()).toEqual([
      "customerId",
      "priority",
      "title",
    ]);
  });

  it("does not let technicians create orders", async () => {
    const owner = await signUpOwner();
    const customer = await createCustomer(owner);
    const technician = await signInAs("technician", owner.organizationId);

    const response = await technician.agent
      .post("/api/v1/work-orders")
      .send({ customerId: customer.id, title: "Nope" })
      .expect(403);
    expect(problemOf(response.body).code).toBe("FORBIDDEN");
  });

  it("requires a session", async () => {
    await api().post("/api/v1/work-orders").send({ title: "Anon" }).expect(401);
  });
});

describe("GET /api/v1/work-orders", () => {
  it("includes the customer's address in the list and the detail (FO-075)", async () => {
    const owner = await signUpOwner();
    const response = await owner.agent
      .post("/api/v1/customers")
      .send({ name: "Nordic Bakery", address: "Storgatan 1, Lund" })
      .expect(201);
    const bakery = customerSchema.parse(response.body);
    const gym = await createCustomer(owner, "Lakeside Gym");
    const order = await createOrder(owner, { customerId: bakery.id, title: "Oven not heating" });
    await createOrder(owner, { customerId: gym.id, title: "Treadmill noise" });

    expect(order.customer).toEqual({
      id: bakery.id,
      name: "Nordic Bakery",
      address: "Storgatan 1, Lund",
    });
    const detail = await owner.agent.get(`/api/v1/work-orders/${order.id}`).expect(200);
    expect(workOrderSchema.parse(detail.body).customer.address).toBe("Storgatan 1, Lund");
    expect((await listOrders(owner)).items.map((item) => item.customer.address)).toEqual([
      null,
      "Storgatan 1, Lund",
    ]);
  });

  it("lists newest first, filters, searches and pages", async () => {
    const owner = await signUpOwner();
    const bakery = await createCustomer(owner, "Nordic Bakery");
    const gym = await createCustomer(owner, "Lakeside Gym");
    await createOrder(owner, { customerId: bakery.id, title: "Oven not heating" });
    const second = await createOrder(owner, { customerId: gym.id, title: "Treadmill noise" });
    await prisma.workOrder.update({ where: { id: second.id }, data: { status: "IN_PROGRESS" } });
    await createOrder(owner, { customerId: gym.id, title: "Yearly service" });

    const all = await listOrders(owner);
    expect(all.total).toBe(3);
    expect(all.items.map((order) => order.number)).toEqual(["WO-1003", "WO-1002", "WO-1001"]);

    expect((await listOrders(owner, "?status=IN_PROGRESS")).items[0]?.number).toBe("WO-1002");
    expect((await listOrders(owner, `?customerId=${bakery.id}`)).total).toBe(1);
    expect((await listOrders(owner, "?q=lakeside")).total).toBe(2);
    expect((await listOrders(owner, "?q=wo-1001")).items[0]?.title).toBe("Oven not heating");
    expect((await listOrders(owner, "?sort=number")).items[0]?.number).toBe("WO-1001");

    const page2 = await listOrders(owner, "?pageSize=2&page=2");
    expect(page2).toMatchObject({ page: 2, pageSize: 2, total: 3 });
    expect(page2.items.map((order) => order.number)).toEqual(["WO-1001"]);
  });

  it("never shows another organization's orders", async () => {
    const owner = await signUpOwner("Ours AB");
    const other = await signUpOwner("Theirs AB");
    await createOrder(other, { customerId: (await createCustomer(other)).id, title: "Theirs" });

    expect(await listOrders(owner)).toMatchObject({ items: [], total: 0 });
  });

  it("shows technicians only the orders assigned to them", async () => {
    const owner = await signUpOwner();
    const customer = await createCustomer(owner);
    const technician = await signInAs("technician", owner.organizationId);
    const mine = await createOrder(owner, { customerId: customer.id, title: "Mine" });
    await createOrder(owner, { customerId: customer.id, title: "Unassigned" });
    // Assignment has its own endpoint in FO-032; set it directly for now.
    await prisma.workOrder.update({
      where: { id: mine.id },
      data: { assigneeId: technician.userId, status: "ASSIGNED" },
    });

    const list = await listOrders(technician);
    expect(list.items.map((order) => order.title)).toEqual(["Mine"]);
    expect(list.items[0]?.assignee?.id).toBe(technician.userId);

    // A filter cannot widen the scope.
    expect((await listOrders(technician, `?assigneeId=${owner.userId}`)).total).toBe(0);
    expect((await listOrders(owner, "?assigneeId=me")).total).toBe(0);
  });

  it("refuses customer users, who read their orders through /portal (FO-045)", async () => {
    const owner = await signUpOwner();
    const customer = await createCustomer(owner);
    const order = await createOrder(owner, { customerId: customer.id, title: "Theirs" });
    const customerUser = await signInAs("customer", owner.organizationId, customer.id);

    await customerUser.agent.get("/api/v1/work-orders").expect(403);
    await customerUser.agent.get(`/api/v1/work-orders/${order.id}`).expect(403);
    await customerUser.agent.get(`/api/v1/work-orders/${order.id}/events`).expect(403);
    await customerUser.agent.get(`/api/v1/work-orders/${order.id}/checklist`).expect(403);
  });

  it("rejects an unknown status", async () => {
    const owner = await signUpOwner();
    await owner.agent.get("/api/v1/work-orders?status=DONE").expect(400);
  });
});
