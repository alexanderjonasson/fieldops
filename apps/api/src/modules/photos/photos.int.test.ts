import {
  customerSchema,
  machineSchema,
  photoSchema,
  photosSchema,
  problemDetailsSchema,
  workOrderSchema,
} from "@fieldops/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../db/client";
import { resetDatabase, signInAs, signUpOwner, type SignedIn } from "../../test/integration";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

/** The first bytes of a JPEG and some made-up data: enough for the type check. */
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8]);

const createCustomer = async (as: SignedIn, name: string) =>
  customerSchema.parse((await as.agent.post("/api/v1/customers").send({ name }).expect(201)).body);

const createMachine = async (as: SignedIn, customerId: string) =>
  machineSchema.parse(
    (await as.agent.post("/api/v1/machines").send({ customerId, name: "Oven 2" }).expect(201)).body,
  );

const createOrder = async (as: SignedIn, customerId: string, title = "Oven not heating") =>
  workOrderSchema.parse(
    (await as.agent.post("/api/v1/work-orders").send({ customerId, title }).expect(201)).body,
  );

const upload = (as: SignedIn, path: string, body: Buffer = jpeg, type = "image/jpeg") =>
  as.agent.post(`/api/v1${path}`).set("Content-Type", type).send(body);

const photosOf = async (as: SignedIn, path: string) =>
  photosSchema.parse((await as.agent.get(`/api/v1${path}`).expect(200)).body).items;

const fieldErrors = (body: unknown) => problemDetailsSchema.parse(body).errors;

const setup = async () => {
  const owner = await signUpOwner();
  const ours = await createCustomer(owner, "Nordic Bakery");
  const theirs = await createCustomer(owner, "Other Bakery");
  const machine = await createMachine(owner, ours.id);
  const order = await createOrder(owner, ours.id);
  const theirOrder = await createOrder(owner, theirs.id, "Not yours");
  return { owner, ours, machine, order, theirOrder };
};

describe("work order photos", () => {
  it("stores a photo, lists it and serves the same bytes", async () => {
    const { owner, order } = await setup();

    const created = photoSchema.parse(
      (await upload(owner, `/work-orders/${order.id}/photos`).expect(201)).body,
    );
    expect(created.uploadedBy?.name).toBe("Test Owner");
    expect(await photosOf(owner, `/work-orders/${order.id}/photos`)).toEqual([created]);

    const image = await owner.agent.get(created.url).expect(200);
    expect(image.headers["content-type"]).toBe("image/jpeg");
    expect(Buffer.compare(image.body as Buffer, jpeg)).toBe(0);
  });

  it("refuses anything that is not an image, whatever the Content-Type says", async () => {
    const { owner, order } = await setup();

    const response = await upload(
      owner,
      `/work-orders/${order.id}/photos`,
      Buffer.from("<script>alert(1)</script>"),
    ).expect(400);
    expect(fieldErrors(response.body)).toEqual([
      { path: "photo", message: "Choose a JPEG, PNG or WebP image" },
    ]);
    await upload(owner, `/work-orders/${order.id}/photos`, Buffer.alloc(3 * 1024 * 1024)).expect(
      413,
    );
  });

  it("lets technicians add photos, and keeps them to orders they can see", async () => {
    const { owner, order, theirOrder } = await setup();
    const technician = await signInAs("technician", owner.organizationId);
    await owner.agent
      .post(`/api/v1/work-orders/${order.id}/assign`)
      .send({ assigneeId: technician.userId, version: 0 })
      .expect(200);

    await upload(technician, `/work-orders/${order.id}/photos`).expect(201);
    await upload(technician, `/work-orders/${theirOrder.id}/photos`).expect(404);
  });

  it("is 404 in another organization and 403 for customer users", async () => {
    const { owner, ours, order } = await setup();
    const photo = photoSchema.parse(
      (await upload(owner, `/work-orders/${order.id}/photos`).expect(201)).body,
    );
    const other = await signUpOwner("Theirs AB");
    const customerUser = await signInAs("customer", owner.organizationId, ours.id);

    await other.agent.get(`/api/v1/work-orders/${order.id}/photos`).expect(404);
    await upload(other, `/work-orders/${order.id}/photos`).expect(404);
    await other.agent.get(photo.url).expect(404);
    await customerUser.agent.get(`/api/v1/work-orders/${order.id}/photos`).expect(403);
    await customerUser.agent.get(photo.url).expect(403);
  });

  it("lets only the uploader remove a photo", async () => {
    const { owner, order } = await setup();
    const dispatcher = await signInAs("dispatcher", owner.organizationId);
    const photo = photoSchema.parse(
      (await upload(owner, `/work-orders/${order.id}/photos`).expect(201)).body,
    );

    await dispatcher.agent.delete(photo.url).expect(403);
    await owner.agent.delete(photo.url).expect(204);
    expect(await photosOf(owner, `/work-orders/${order.id}/photos`)).toEqual([]);
  });
});

describe("machine photos", () => {
  it("lets the office add photos, and technicians only look", async () => {
    const { owner, machine } = await setup();
    const technician = await signInAs("technician", owner.organizationId);

    await upload(owner, `/machines/${machine.id}/photos`).expect(201);
    await upload(technician, `/machines/${machine.id}/photos`).expect(403);
    expect(await photosOf(technician, `/machines/${machine.id}/photos`)).toHaveLength(1);
  });
});

describe("portal photos", () => {
  it("lets a customer user add and see photos on their own orders and machines", async () => {
    const { owner, ours, machine, order } = await setup();
    await upload(owner, `/machines/${machine.id}/photos`).expect(201);
    const customerUser = await signInAs("customer", owner.organizationId, ours.id);

    const added = photoSchema.parse(
      (await upload(customerUser, `/portal/orders/${order.id}/photos`).expect(201)).body,
    );
    expect(added.url).toBe(`/api/v1/portal/photos/${added.id}`);
    await customerUser.agent.get(added.url).expect(200);
    expect(await photosOf(owner, `/work-orders/${order.id}/photos`)).toHaveLength(1);

    const machinePhotos = await photosOf(customerUser, `/portal/machines/${machine.id}/photos`);
    expect(machinePhotos).toHaveLength(1);
    await customerUser.agent.get(machinePhotos[0]?.url ?? "").expect(200);
  });

  it("lets a customer user remove their own photo, but not one the office added", async () => {
    const { owner, ours, order } = await setup();
    const customerUser = await signInAs("customer", owner.organizationId, ours.id);
    await upload(owner, `/work-orders/${order.id}/photos`).expect(201);
    const own = photoSchema.parse(
      (await upload(customerUser, `/portal/orders/${order.id}/photos`).expect(201)).body,
    );
    const list = () => photosOf(customerUser, `/portal/orders/${order.id}/photos`);
    const office = (await list()).find((photo) => photo.id !== own.id);

    await customerUser.agent.delete(office?.url ?? "").expect(403);
    await customerUser.agent.delete(own.url).expect(204);
    expect((await list()).map((photo) => photo.id)).toEqual([office?.id]);
  });

  it("is 404 for another customer's order, photo or machine, and 403 for staff", async () => {
    const { owner, theirOrder } = await setup();
    const theirs = await createCustomer(owner, "Third Bakery");
    const theirMachine = await createMachine(owner, theirs.id);
    const theirPhoto = photoSchema.parse(
      (await upload(owner, `/work-orders/${theirOrder.id}/photos`).expect(201)).body,
    );
    const customerUser = await signInAs(
      "customer",
      owner.organizationId,
      (await createCustomer(owner, "Fourth Bakery")).id,
    );

    await upload(customerUser, `/portal/orders/${theirOrder.id}/photos`).expect(404);
    await customerUser.agent.get(`/api/v1/portal/photos/${theirPhoto.id}`).expect(404);
    await customerUser.agent.get(`/api/v1/portal/machines/${theirMachine.id}/photos`).expect(404);
    await owner.agent.get(`/api/v1/portal/photos/${theirPhoto.id}`).expect(403);
    await customerUser.agent.delete(`/api/v1/portal/photos/${theirPhoto.id}`).expect(404);
    await owner.agent.delete(`/api/v1/portal/photos/${theirPhoto.id}`).expect(403);
  });
});
