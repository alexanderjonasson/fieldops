import {
  customerSchema,
  paginatedCustomersSchema,
  problemDetailsSchema,
  workOrderSchema,
} from "@fieldops/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../db/client";
import { api, resetDatabase, signInAs, signUpOwner, type SignedIn } from "../../test/integration";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

const createCustomer = async (as: SignedIn, body: Record<string, unknown>) => {
  const response = await as.agent.post("/api/v1/customers").send(body).expect(201);
  return customerSchema.parse(response.body);
};

const listCustomers = async (as: SignedIn, query = "") => {
  const response = await as.agent.get(`/api/v1/customers${query}`).expect(200);
  return paginatedCustomersSchema.parse(response.body);
};

describe("POST /api/v1/customers", () => {
  it("creates a customer and stores empty optional fields as null", async () => {
    const owner = await signUpOwner();

    const customer = await createCustomer(owner, {
      name: "  Nordic Bakery AB ",
      orgNumber: "556677-8899",
      contactEmail: "info@nordicbakery.test",
      address: "",
    });

    expect(customer).toMatchObject({
      name: "Nordic Bakery AB",
      orgNumber: "556677-8899",
      contactEmail: "info@nordicbakery.test",
      address: null,
      phone: null,
      archivedAt: null,
    });
  });

  it("returns a validation error per field", async () => {
    const owner = await signUpOwner();

    const response = await owner.agent
      .post("/api/v1/customers")
      .send({ name: " ", contactEmail: "not-an-email", phone: "1".repeat(31) })
      .expect(400);

    const problem = problemDetailsSchema.parse(response.body);
    expect(problem.code).toBe("VALIDATION_FAILED");
    expect(problem.errors?.map((error) => error.path).sort()).toEqual([
      "contactEmail",
      "name",
      "phone",
    ]);
  });

  it("does not let technicians create customers", async () => {
    const owner = await signUpOwner();
    const technician = await signInAs("technician", owner.organizationId);

    const response = await technician.agent
      .post("/api/v1/customers")
      .send({ name: "Nope AB" })
      .expect(403);
    expect(problemDetailsSchema.parse(response.body).code).toBe("FORBIDDEN");
  });

  it("requires a session", async () => {
    await api().post("/api/v1/customers").send({ name: "Anon AB" }).expect(401);
  });
});

describe("GET /api/v1/customers", () => {
  it("searches name, org number, email and phone, case-insensitively", async () => {
    const owner = await signUpOwner();
    await createCustomer(owner, { name: "Nordic Bakery AB" });
    await createCustomer(owner, { name: "Lakeside Gym", orgNumber: "556100-0001" });
    await createCustomer(owner, { name: "City Café", contactEmail: "hello@NORDIC.test" });

    const byName = await listCustomers(owner, "?q=nordic");
    expect(byName.items.map((c) => c.name)).toEqual(["City Café", "Nordic Bakery AB"]);

    const byOrgNumber = await listCustomers(owner, "?q=556100");
    expect(byOrgNumber.items.map((c) => c.name)).toEqual(["Lakeside Gym"]);
  });

  it("takes % and _ in the search literally (FO-070)", async () => {
    const owner = await signUpOwner();
    await createCustomer(owner, { name: "Nordic Bakery AB" });
    await createCustomer(owner, { name: "100% Clean_AB" });

    const names = async (q: string) =>
      (await listCustomers(owner, `?q=${encodeURIComponent(q)}`)).items.map((c) => c.name);
    expect(await names("%")).toEqual(["100% Clean_AB"]);
    expect(await names("n_AB")).toEqual(["100% Clean_AB"]);
    expect(await names("c%n")).toEqual([]);
  });

  it("pages results sorted by name", async () => {
    const owner = await signUpOwner();
    for (const name of ["Delta", "Alpha", "Echo", "Charlie", "Bravo"]) {
      await createCustomer(owner, { name });
    }

    const second = await listCustomers(owner, "?page=2&pageSize=2");

    expect(second).toMatchObject({ page: 2, pageSize: 2, total: 5 });
    expect(second.items.map((c) => c.name)).toEqual(["Charlie", "Delta"]);
  });

  it("hides archived customers unless includeArchived=true", async () => {
    const owner = await signUpOwner();
    await createCustomer(owner, { name: "Active AB" });
    const archived = await createCustomer(owner, { name: "Archived AB" });
    await prisma.customer.update({ where: { id: archived.id }, data: { archivedAt: new Date() } });

    expect((await listCustomers(owner)).items.map((c) => c.name)).toEqual(["Active AB"]);
    expect((await listCustomers(owner, "?includeArchived=false")).total).toBe(1);
    expect((await listCustomers(owner, "?includeArchived=true")).total).toBe(2);
  });

  it("rejects invalid paging with field errors", async () => {
    const owner = await signUpOwner();

    const response = await owner.agent.get("/api/v1/customers?pageSize=500").expect(400);
    expect(problemDetailsSchema.parse(response.body).errors?.[0]?.path).toBe("pageSize");
  });

  it("lets technicians read customers", async () => {
    const owner = await signUpOwner();
    await createCustomer(owner, { name: "Nordic Bakery AB" });
    const technician = await signInAs("technician", owner.organizationId);

    expect((await listCustomers(technician)).total).toBe(1);
  });

  it("shows customer users nothing until they are linked to a customer (FO-036)", async () => {
    const owner = await signUpOwner();
    const { id } = await createCustomer(owner, { name: "Nordic Bakery AB" });
    const customerUser = await signInAs("customer", owner.organizationId);

    expect((await listCustomers(customerUser)).total).toBe(0);
    await customerUser.agent.get(`/api/v1/customers/${id}`).expect(404);
  });
});

describe("GET and PATCH /api/v1/customers/:id", () => {
  it("returns one customer", async () => {
    const owner = await signUpOwner();
    const created = await createCustomer(owner, { name: "Nordic Bakery AB" });

    const response = await owner.agent.get(`/api/v1/customers/${created.id}`).expect(200);
    expect(customerSchema.parse(response.body)).toEqual(created);
  });

  it("returns 404 for an unknown id", async () => {
    const owner = await signUpOwner();

    const response = await owner.agent.get("/api/v1/customers/does-not-exist").expect(404);
    expect(problemDetailsSchema.parse(response.body).code).toBe("NOT_FOUND");
  });

  it("updates only the fields that are sent, and clears a field sent empty", async () => {
    const owner = await signUpOwner();
    const created = await createCustomer(owner, {
      name: "Nordic Bakery AB",
      phone: "08-123 45 67",
      address: "Storgatan 1",
    });

    const response = await owner.agent
      .patch(`/api/v1/customers/${created.id}`)
      .send({ name: "Nordic Bakery Group AB", phone: "" })
      .expect(200);

    expect(customerSchema.parse(response.body)).toMatchObject({
      name: "Nordic Bakery Group AB",
      phone: null,
      address: "Storgatan 1",
    });
  });

  it("returns field errors for an invalid update", async () => {
    const owner = await signUpOwner();
    const { id } = await createCustomer(owner, { name: "Nordic Bakery AB" });

    const response = await owner.agent
      .patch(`/api/v1/customers/${id}`)
      .send({ name: "", contactEmail: "nope" })
      .expect(400);
    expect(
      problemDetailsSchema
        .parse(response.body)
        .errors?.map((error) => error.path)
        .sort(),
    ).toEqual(["contactEmail", "name"]);
  });

  it("does not let technicians update customers", async () => {
    const owner = await signUpOwner();
    const { id } = await createCustomer(owner, { name: "Nordic Bakery AB" });
    const technician = await signInAs("technician", owner.organizationId);

    await technician.agent.patch(`/api/v1/customers/${id}`).send({ name: "Hacked" }).expect(403);
  });
});

describe("another organization's customers", () => {
  it("are invisible: list excludes them, get and patch return 404", async () => {
    const acme = await signUpOwner("Acme Service AB");
    const other = await signUpOwner("Other Service AB");
    const theirs = await createCustomer(other, { name: "Their Customer AB" });

    expect((await listCustomers(acme)).total).toBe(0);
    expect((await listCustomers(acme, "?q=Their")).total).toBe(0);
    await acme.agent.get(`/api/v1/customers/${theirs.id}`).expect(404);
    await acme.agent
      .patch(`/api/v1/customers/${theirs.id}`)
      .send({ name: "Taken over" })
      .expect(404);

    const unchanged = await prisma.customer.findUniqueOrThrow({ where: { id: theirs.id } });
    expect(unchanged.name).toBe("Their Customer AB");
  });
});

describe("POST /api/v1/customers/:id/archive and /restore", () => {
  it("hides an archived customer by default, keeps its work orders and blocks new ones", async () => {
    const owner = await signUpOwner();
    const customer = await createCustomer(owner, { name: "Old Mill AB" });
    const order = await owner.agent
      .post("/api/v1/work-orders")
      .send({ customerId: customer.id, title: "Yearly service" })
      .expect(201);

    const archived = customerSchema.parse(
      (await owner.agent.post(`/api/v1/customers/${customer.id}/archive`).expect(200)).body,
    );
    expect(archived.archivedAt).not.toBeNull();

    expect((await listCustomers(owner)).total).toBe(0);
    expect((await listCustomers(owner, "?includeArchived=true")).items[0]?.id).toBe(customer.id);
    // History stays: the old order still shows its customer.
    const kept = await owner.agent
      .get(`/api/v1/work-orders/${workOrderSchema.parse(order.body).id}`)
      .expect(200);
    expect(workOrderSchema.parse(kept.body).customer.id).toBe(customer.id);

    const blocked = await owner.agent
      .post("/api/v1/work-orders")
      .send({ customerId: customer.id, title: "New job" })
      .expect(400);
    expect(problemDetailsSchema.parse(blocked.body).errors?.[0]?.message).toBe(
      "Customer is archived",
    );
  });

  it("keeps the first archive date, and restore brings the customer back", async () => {
    const owner = await signUpOwner();
    const { id } = await createCustomer(owner, { name: "Old Mill AB" });

    const first = await owner.agent.post(`/api/v1/customers/${id}/archive`).expect(200);
    const again = await owner.agent.post(`/api/v1/customers/${id}/archive`).expect(200);
    expect(customerSchema.parse(again.body).archivedAt).toBe(
      customerSchema.parse(first.body).archivedAt,
    );

    const restored = await owner.agent.post(`/api/v1/customers/${id}/restore`).expect(200);
    expect(customerSchema.parse(restored.body).archivedAt).toBeNull();
    await owner.agent.post(`/api/v1/customers/${id}/restore`).expect(200);
    expect((await listCustomers(owner)).items.map((c) => c.id)).toEqual([id]);
  });

  it("does not let technicians archive or restore", async () => {
    const owner = await signUpOwner();
    const { id } = await createCustomer(owner, { name: "Nordic Bakery AB" });
    const technician = await signInAs("technician", owner.organizationId);

    await technician.agent.post(`/api/v1/customers/${id}/archive`).expect(403);
    await technician.agent.post(`/api/v1/customers/${id}/restore`).expect(403);
    await api().post(`/api/v1/customers/${id}/archive`).expect(401);
  });

  it("returns 404 for another organization's customer and leaves it alone", async () => {
    const acme = await signUpOwner("Acme Service AB");
    const other = await signUpOwner("Other Service AB");
    const theirs = await createCustomer(other, { name: "Their Customer AB" });

    await acme.agent.post(`/api/v1/customers/${theirs.id}/archive`).expect(404);
    await acme.agent.post(`/api/v1/customers/${theirs.id}/restore`).expect(404);

    const unchanged = await prisma.customer.findUniqueOrThrow({ where: { id: theirs.id } });
    expect(unchanged.archivedAt).toBeNull();
  });
});
