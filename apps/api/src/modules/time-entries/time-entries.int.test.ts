import {
  customerSchema,
  problemDetailsSchema,
  timeEntriesSchema,
  timeEntrySchema,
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

const url = (orderId: string, entryId?: string) =>
  `/api/v1/work-orders/${orderId}/time-entries${entryId ? `/${entryId}` : ""}`;

const log = async (as: SignedIn, orderId: string, body: Record<string, unknown>) =>
  timeEntrySchema.parse((await as.agent.post(url(orderId)).send(body).expect(201)).body);

const codeOf = (body: unknown) => problemDetailsSchema.parse(body).code;

describe("work order time entries", () => {
  it("logs time as the signed-in user and sums it, newest day first", async () => {
    const { owner, technician, orderId } = await setup();
    await log(technician, orderId, {
      minutes: 60,
      workedOn: "2026-12-05",
      note: "Troubleshooting",
    });
    await log(technician, orderId, { minutes: 30, workedOn: "2026-12-06", note: "Ordered part" });

    const { items, totalMinutes } = timeEntriesSchema.parse(
      (await owner.agent.get(url(orderId)).expect(200)).body,
    );
    expect(totalMinutes).toBe(90);
    expect(items.map((entry) => [entry.workedOn, entry.minutes, entry.note])).toEqual([
      ["2026-12-06", 30, "Ordered part"],
      ["2026-12-05", 60, "Troubleshooting"],
    ]);
    expect(items[0]?.user).toEqual({ id: technician.userId, name: "Test technician" });
  });

  it("defaults the work day to today", async () => {
    const { technician, orderId } = await setup();
    const entry = await log(technician, orderId, { minutes: 15 });
    expect(entry.workedOn).toBe(new Date().toISOString().slice(0, 10));
  });

  it("needs more than 0 whole minutes", async () => {
    const { technician, orderId } = await setup();
    for (const minutes of [0, -30, 12.5]) {
      const response = await technician.agent.post(url(orderId)).send({ minutes }).expect(400);
      expect(codeOf(response.body)).toBe("VALIDATION_FAILED");
    }
  });

  it("never shows time entries to customer users", async () => {
    const { technician, owner, orderId } = await setup();
    await log(technician, orderId, { minutes: 45 });
    const customerUser = await signInAs("customer", owner.organizationId);

    const response = await customerUser.agent.get(url(orderId)).expect(403);
    expect(codeOf(response.body)).toBe("FORBIDDEN");
    await customerUser.agent.post(url(orderId)).send({ minutes: 10 }).expect(403);
  });

  it("removes only your own entries", async () => {
    const { owner, technician, orderId } = await setup();
    const mine = await log(technician, orderId, { minutes: 20 });
    const theirs = await log(owner, orderId, { minutes: 10 });

    await technician.agent.delete(url(orderId, theirs.id)).expect(403);
    await technician.agent.delete(url(orderId, mine.id)).expect(204);
    const { items } = timeEntriesSchema.parse(
      (await owner.agent.get(url(orderId)).expect(200)).body,
    );
    expect(items.map((entry) => entry.id)).toEqual([theirs.id]);
  });

  it("refuses time on an invoiced or cancelled order", async () => {
    const { owner, orderId } = await setup();
    await owner.agent
      .post(`/api/v1/work-orders/${orderId}/transitions`)
      .send({ action: "cancel", version: 1 })
      .expect(200);

    const response = await owner.agent.post(url(orderId)).send({ minutes: 30 }).expect(409);
    expect(codeOf(response.body)).toBe("INVALID_TRANSITION");
  });

  it("is 404 for another organization and an unassigned technician", async () => {
    const { owner, orderId } = await setup();
    const entry = await log(owner, orderId, { minutes: 30 });
    const other = await signUpOwner("Theirs AB");
    const otherTechnician = await signInAs("technician", owner.organizationId);

    await other.agent.get(url(orderId)).expect(404);
    await other.agent.post(url(orderId)).send({ minutes: 30 }).expect(404);
    await other.agent.delete(url(orderId, entry.id)).expect(404);
    await otherTechnician.agent.get(url(orderId)).expect(404);
    await owner.agent.delete(url(orderId, "missing")).expect(404);
  });
});
