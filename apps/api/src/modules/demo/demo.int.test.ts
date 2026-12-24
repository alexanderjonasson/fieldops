import {
  meResponseSchema,
  paginatedPortalOrdersSchema,
  paginatedWorkOrdersSchema,
  problemDetailsSchema,
} from "@fieldops/shared";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "../../app";
import { prisma } from "../../db/client";
import { api, origin, resetDatabase, signUpOwner } from "../../test/integration";
import { DEMO_LIFETIME_MS, deleteExpiredDemos } from "./service";

// Each demo writes a whole organization: allow a few seconds per demo on a busy machine.
vi.setConfig({ testTimeout: 60_000 });

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

/** A visitor's browser: POST /demo, then the agent keeps the demo session cookie. */
const startDemo = async () => {
  const agent = request.agent(app);
  const response = await agent.post("/api/v1/demo").set("Origin", origin).expect(200);
  return { agent, me: meResponseSchema.parse(response.body) };
};

const switchTo = (agent: ReturnType<typeof request.agent>, role: string) =>
  agent.post("/api/v1/demo/switch").set("Origin", origin).send({ role });

describe("POST /api/v1/demo", () => {
  it("creates a demo organization with sample data, signed in as its dispatcher", async () => {
    const { agent, me } = await startDemo();

    expect(me).toMatchObject({
      role: "dispatcher",
      customerId: null,
      organization: { name: "Demo Service AB", isDemo: true },
    });
    const again = meResponseSchema.parse((await agent.get("/api/v1/me").expect(200)).body);
    expect(again).toEqual(me);

    const organizationId = me.organization.id;
    expect(await prisma.workOrder.count({ where: { organizationId } })).toBe(150);
    expect(await prisma.customer.count({ where: { organizationId } })).toBe(40);
    const orders = paginatedWorkOrdersSchema.parse(
      (await agent.get("/api/v1/work-orders").expect(200)).body,
    );
    expect(orders.total).toBe(150);
  });

  it("gives every visitor their own organization", async () => {
    const first = await startDemo();
    const second = await startDemo();

    expect(second.me.organization.id).not.toBe(first.me.organization.id);
    expect(await prisma.demoOrganization.count()).toBe(2);
  });

  it("deletes demos older than 24 hours, and nothing else, when the next one starts", async () => {
    const owner = await signUpOwner("Real AB");
    const old = await startDemo();
    const oldId = old.me.organization.id;
    await prisma.demoOrganization.update({
      where: { organizationId: oldId },
      data: { createdAt: new Date(Date.now() - DEMO_LIFETIME_MS - 60_000) },
    });
    const oldUsers = await prisma.member.findMany({
      where: { organizationId: oldId },
      select: { userId: true },
    });
    // The visitor invited a customer user: that link to the customer must not block the cleanup.
    const customer = await prisma.customer.findFirstOrThrow({ where: { organizationId: oldId } });
    await prisma.invitation.create({
      data: {
        id: crypto.randomUUID(),
        organizationId: oldId,
        email: "contact@customer.test",
        role: "customer",
        inviterId: old.me.user.id,
        customer: { create: { customerId: customer.id } },
      },
    });
    const recent = await startDemo();

    await startDemo();

    expect(await prisma.organization.findUnique({ where: { id: oldId } })).toBeNull();
    expect(await prisma.user.count({ where: { id: { in: oldUsers.map((m) => m.userId) } } })).toBe(
      0,
    );
    expect(await prisma.workOrder.count({ where: { organizationId: oldId } })).toBe(0);
    expect(await prisma.invitationCustomer.count({ where: { customerId: customer.id } })).toBe(0);
    // The old visitor's session is gone with its user.
    await old.agent.get("/api/v1/me").expect(401);
    // A recent demo and a real organization stay.
    await recent.agent.get("/api/v1/me").expect(200);
    await owner.agent.get("/api/v1/me").expect(200);
    expect(await prisma.demoOrganization.count()).toBe(2);
  });

  it("deletes the oldest demos beyond the number to keep", async () => {
    const oldest = await startDemo();
    const newest = await startDemo();

    expect(await deleteExpiredDemos(1)).toBe(1);

    await oldest.agent.get("/api/v1/me").expect(401);
    await newest.agent.get("/api/v1/me").expect(200);
  });

  it("refuses a request from another origin", async () => {
    const response = await api().post("/api/v1/demo").set("Origin", "https://evil.example");
    expect(response.status).toBe(403);
    expect(await prisma.organization.count()).toBe(0);
  });
});

describe("POST /api/v1/demo/switch", () => {
  it("switches to the technician with the most open orders", async () => {
    const { agent, me } = await startDemo();

    const response = await switchTo(agent, "technician").expect(200);
    const technician = meResponseSchema.parse(response.body);

    expect(technician).toMatchObject({
      role: "technician",
      organization: { id: me.organization.id, isDemo: true },
    });
    // Nobody else in the demo has more orders in progress.
    const open = await prisma.workOrder.groupBy({
      by: ["assigneeId"],
      where: {
        organizationId: me.organization.id,
        status: { in: ["ASSIGNED", "IN_PROGRESS", "WAITING_FOR_PARTS"] },
      },
      _count: true,
    });
    const most = Math.max(...open.map((group) => group._count));
    const theirs = open.find((group) => group.assigneeId === technician.user.id)?._count ?? 0;
    expect(theirs).toBe(most);
    expect(theirs).toBeGreaterThan(0);
  });

  it("switches to the customer, who sees their own orders in the portal", async () => {
    const { agent } = await startDemo();

    const customer = meResponseSchema.parse((await switchTo(agent, "customer").expect(200)).body);

    expect(customer.role).toBe("customer");
    expect(customer.customerId).not.toBeNull();
    const orders = paginatedPortalOrdersSchema.parse(
      (await agent.get("/api/v1/portal/orders").expect(200)).body,
    );
    expect(orders.total).toBeGreaterThan(0);

    // And back again.
    const dispatcher = meResponseSchema.parse(
      (await switchTo(agent, "dispatcher").expect(200)).body,
    );
    expect(dispatcher.role).toBe("dispatcher");
  });

  it("is 404 outside a demo organization", async () => {
    const owner = await signUpOwner();
    const response = await owner.agent
      .post("/api/v1/demo/switch")
      .set("Origin", origin)
      .send({ role: "technician" })
      .expect(404);
    expect(problemDetailsSchema.parse(response.body).code).toBe("NOT_FOUND");
  });

  it("only switches to the demo roles", async () => {
    const { agent } = await startDemo();
    await switchTo(agent, "owner").expect(400);
  });

  it("needs a session and a trusted origin", async () => {
    await api()
      .post("/api/v1/demo/switch")
      .set("Origin", origin)
      .send({ role: "technician" })
      .expect(401);
    const { agent } = await startDemo();
    await agent.post("/api/v1/demo/switch").send({ role: "technician" }).expect(403);
  });
});

describe("demo users", () => {
  it("cannot sign in with a password from outside", async () => {
    const { me } = await startDemo();

    await api()
      .post("/api/auth/sign-in/email")
      .set("Origin", origin)
      .send({ email: me.user.email, password: "fieldops-seed" })
      .expect(401);
  });
});
