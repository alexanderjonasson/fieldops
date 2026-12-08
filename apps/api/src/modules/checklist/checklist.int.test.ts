import {
  checklistItemSchema,
  checklistSchema,
  customerSchema,
  problemDetailsSchema,
  workOrderSchema,
} from "@fieldops/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../db/client";
import { resetDatabase, signInAs, signUpOwner, type SignedIn } from "../../test/integration";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

/** An owner, a technician and one order assigned to that technician (version 1, ASSIGNED). */
const setup = async () => {
  const owner = await signUpOwner();
  const technician = await signInAs("technician", owner.organizationId);
  const customer = customerSchema.parse(
    (await owner.agent.post("/api/v1/customers").send({ name: "Nordic Bakery" }).expect(201)).body,
  );
  const created = workOrderSchema.parse(
    (
      await owner.agent
        .post("/api/v1/work-orders")
        .send({ customerId: customer.id, title: "Display error E12" })
        .expect(201)
    ).body,
  );
  await owner.agent
    .post(`/api/v1/work-orders/${created.id}/assign`)
    .send({ assigneeId: technician.userId, version: 0 })
    .expect(200);
  return { owner, technician, orderId: created.id };
};

const url = (orderId: string, itemId?: string) =>
  `/api/v1/work-orders/${orderId}/checklist${itemId ? `/${itemId}` : ""}`;

const addItem = async (as: SignedIn, orderId: string, label: string) =>
  checklistItemSchema.parse((await as.agent.post(url(orderId)).send({ label }).expect(201)).body);

const transition = (as: SignedIn, orderId: string, action: string, version: number) =>
  as.agent.post(`/api/v1/work-orders/${orderId}/transitions`).send({ action, version });

const codeOf = (body: unknown) => problemDetailsSchema.parse(body).code;

describe("work order checklist", () => {
  it("adds items in order and lets the assigned technician tick them", async () => {
    const { owner, technician, orderId } = await setup();
    const first = await addItem(owner, orderId, "Read error log");
    await addItem(owner, orderId, "Test run 10 min");

    const ticked = checklistItemSchema.parse(
      (await technician.agent.patch(url(orderId, first.id)).send({ done: true }).expect(200)).body,
    );
    expect(ticked).toMatchObject({
      done: true,
      doneBy: { id: technician.userId, name: "Test technician" },
    });

    const { items } = checklistSchema.parse(
      (await technician.agent.get(url(orderId)).expect(200)).body,
    );
    expect(items.map((item) => [item.label, item.done])).toEqual([
      ["Read error log", true],
      ["Test run 10 min", false],
    ]);
  });

  it("keeps who ticked an item when it is ticked again, and clears it on untick", async () => {
    const { owner, technician, orderId } = await setup();
    const item = await addItem(owner, orderId, "Check power supply");

    await technician.agent.patch(url(orderId, item.id)).send({ done: true }).expect(200);
    const again = checklistItemSchema.parse(
      (await owner.agent.patch(url(orderId, item.id)).send({ done: true }).expect(200)).body,
    );
    expect(again.doneBy?.id).toBe(technician.userId);

    const unticked = checklistItemSchema.parse(
      (await owner.agent.patch(url(orderId, item.id)).send({ done: false }).expect(200)).body,
    );
    expect(unticked).toMatchObject({ done: false, doneBy: null, doneAt: null });
  });

  it("blocks COMPLETED until every item is done", async () => {
    const { owner, technician, orderId } = await setup();
    const item = await addItem(owner, orderId, "Replace control board");
    await transition(technician, orderId, "start", 1).expect(200);

    const blocked = await transition(technician, orderId, "complete", 2).expect(409);
    expect(codeOf(blocked.body)).toBe("INVALID_TRANSITION");
    expect(problemDetailsSchema.parse(blocked.body).detail).toContain("1 item is not done");

    await technician.agent.patch(url(orderId, item.id)).send({ done: true }).expect(200);
    const done = await transition(technician, orderId, "complete", 2).expect(200);
    expect(workOrderSchema.parse(done.body).status).toBe("COMPLETED");
  });

  it("completes an order without a checklist", async () => {
    const { technician, orderId } = await setup();
    await transition(technician, orderId, "start", 1).expect(200);
    await transition(technician, orderId, "complete", 2).expect(200);
  });

  it("freezes the checklist once the order is closed", async () => {
    const { owner, technician, orderId } = await setup();
    const item = await addItem(owner, orderId, "Read error log");
    await technician.agent.patch(url(orderId, item.id)).send({ done: true }).expect(200);
    await transition(technician, orderId, "start", 1).expect(200);
    await transition(technician, orderId, "complete", 2).expect(200);

    const frozen = await technician.agent
      .patch(url(orderId, item.id))
      .send({ done: false })
      .expect(409);
    expect(codeOf(frozen.body)).toBe("INVALID_TRANSITION");
    await owner.agent.post(url(orderId)).send({ label: "One more" }).expect(409);
  });

  it("leaves planning to the office: technicians cannot add, rename or delete", async () => {
    const { owner, technician, orderId } = await setup();
    const item = await addItem(owner, orderId, "Read error log");

    await technician.agent.post(url(orderId)).send({ label: "Mine" }).expect(403);
    await technician.agent.patch(url(orderId, item.id)).send({ label: "Renamed" }).expect(403);
    await technician.agent.delete(url(orderId, item.id)).expect(403);

    await owner.agent
      .patch(url(orderId, item.id))
      .send({ label: "Read error log twice" })
      .expect(200);
    await owner.agent.delete(url(orderId, item.id)).expect(204);
    const { items } = checklistSchema.parse((await owner.agent.get(url(orderId)).expect(200)).body);
    expect(items).toEqual([]);
  });

  it("is 404 for another organization, an unassigned technician and an unknown item", async () => {
    const { owner, orderId } = await setup();
    const item = await addItem(owner, orderId, "Read error log");
    const other = await signUpOwner("Theirs AB");
    const otherTechnician = await signInAs("technician", owner.organizationId);

    await other.agent.get(url(orderId)).expect(404);
    await other.agent.patch(url(orderId, item.id)).send({ done: true }).expect(404);
    await other.agent.delete(url(orderId, item.id)).expect(404);
    await otherTechnician.agent.patch(url(orderId, item.id)).send({ done: true }).expect(404);
    await owner.agent.patch(url(orderId, "missing")).send({ done: true }).expect(404);
  });

  it("validates the label and an empty update", async () => {
    const { owner, orderId } = await setup();
    const item = await addItem(owner, orderId, "Read error log");

    await owner.agent.post(url(orderId)).send({ label: "   " }).expect(400);
    await owner.agent.patch(url(orderId, item.id)).send({}).expect(400);
  });
});
