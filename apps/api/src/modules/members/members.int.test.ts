import { memberSchema, paginatedMembersSchema, problemDetailsSchema } from "@fieldops/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../db/client";
import { resetDatabase, signInAs, signUpOwner } from "../../test/integration";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

describe("GET /api/v1/members", () => {
  it("lists the organization's members and filters by role", async () => {
    const owner = await signUpOwner();
    const technician = await signInAs("technician", owner.organizationId);
    await signInAs("dispatcher", owner.organizationId);
    const other = await signUpOwner("Theirs AB");
    await signInAs("technician", other.organizationId);

    const all = paginatedMembersSchema.parse(
      (await owner.agent.get("/api/v1/members").expect(200)).body,
    );
    expect(all.total).toBe(3);

    const technicians = paginatedMembersSchema.parse(
      (await owner.agent.get("/api/v1/members?role=technician").expect(200)).body,
    );
    expect(technicians.items).toEqual([
      expect.objectContaining({
        userId: technician.userId,
        name: "Test technician",
        email: technician.email,
        role: "technician",
      }),
    ]);
  });

  it("is forbidden to technicians and customer users", async () => {
    const owner = await signUpOwner();
    for (const role of ["technician", "customer"] as const) {
      const user = await signInAs(role, owner.organizationId);
      const response = await user.agent.get("/api/v1/members").expect(403);
      expect(problemDetailsSchema.parse(response.body).code).toBe("FORBIDDEN");
    }
  });

  it("rejects an unknown role", async () => {
    const owner = await signUpOwner();
    await owner.agent.get("/api/v1/members?role=boss").expect(400);
  });
});

/** The membership id of a signed-in user. */
const memberIdOf = async (user: { userId: string; organizationId: string }) =>
  (
    await prisma.member.findUniqueOrThrow({
      where: {
        organizationId_userId: { organizationId: user.organizationId, userId: user.userId },
      },
    })
  ).id;

const codeOf = (body: unknown) => problemDetailsSchema.parse(body).code;

describe("PATCH /api/v1/members/:id", () => {
  it("lets an owner change a member's role", async () => {
    const owner = await signUpOwner();
    const technician = await signInAs("technician", owner.organizationId);

    const response = await owner.agent
      .patch(`/api/v1/members/${await memberIdOf(technician)}`)
      .send({ role: "dispatcher" })
      .expect(200);

    expect(memberSchema.parse(response.body)).toMatchObject({
      userId: technician.userId,
      role: "dispatcher",
    });
    // The new role applies to the member's next request.
    await technician.agent.get("/api/v1/members").expect(200);
  });

  it("lets an admin change staff, but not owners or into owners", async () => {
    const owner = await signUpOwner();
    const admin = await signInAs("admin", owner.organizationId);
    const technician = await signInAs("technician", owner.organizationId);
    const technicianId = await memberIdOf(technician);

    await admin.agent.patch(`/api/v1/members/${technicianId}`).send({ role: "admin" }).expect(200);
    const toOwner = await admin.agent
      .patch(`/api/v1/members/${technicianId}`)
      .send({ role: "owner" })
      .expect(403);
    expect(codeOf(toOwner.body)).toBe("FORBIDDEN");
    await admin.agent
      .patch(`/api/v1/members/${await memberIdOf(owner)}`)
      .send({ role: "admin" })
      .expect(403);
  });

  it("does not let the last owner stop being an owner", async () => {
    const owner = await signUpOwner();
    const ownerId = await memberIdOf(owner);

    const response = await owner.agent
      .patch(`/api/v1/members/${ownerId}`)
      .send({ role: "admin" })
      .expect(409);
    expect(codeOf(response.body)).toBe("LAST_OWNER");

    // With a second owner, the first can step down.
    const second = await signInAs("technician", owner.organizationId);
    await owner.agent
      .patch(`/api/v1/members/${await memberIdOf(second)}`)
      .send({ role: "owner" })
      .expect(200);
    await owner.agent.patch(`/api/v1/members/${ownerId}`).send({ role: "admin" }).expect(200);
  });

  it("keeps one owner when two owners demote each other at the same time", async () => {
    const first = await signUpOwner();
    const second = await signInAs("owner", first.organizationId);
    const [firstId, secondId] = [await memberIdOf(first), await memberIdOf(second)];

    const results = await Promise.all([
      first.agent.patch(`/api/v1/members/${secondId}`).send({ role: "admin" }),
      second.agent.patch(`/api/v1/members/${firstId}`).send({ role: "admin" }),
    ]);

    // One wins. The other is 409 LAST_OWNER, or 403 when it arrives after its sender stopped
    // being an owner: either way the organization keeps an owner.
    const [won, lost] = results.map((r) => r.status).sort();
    expect(won).toBe(200);
    expect([403, 409]).toContain(lost);
    expect(
      await prisma.member.count({ where: { organizationId: first.organizationId, role: "owner" } }),
    ).toBe(1);
  });

  it("keeps a customer user a customer", async () => {
    const owner = await signUpOwner();
    const customer = await signInAs("customer", owner.organizationId);
    const id = await memberIdOf(customer);

    const response = await owner.agent
      .patch(`/api/v1/members/${id}`)
      .send({ role: "technician" })
      .expect(400);
    expect(problemDetailsSchema.parse(response.body).errors).toEqual([
      expect.objectContaining({ path: "role" }) as unknown,
    ]);
    await owner.agent.patch(`/api/v1/members/${id}`).send({ role: "customer" }).expect(400);
  });

  it("is forbidden to dispatchers and technicians", async () => {
    const owner = await signUpOwner();
    const technician = await signInAs("technician", owner.organizationId);
    const id = await memberIdOf(technician);
    for (const role of ["dispatcher", "technician"] as const) {
      const user = role === "technician" ? technician : await signInAs(role, owner.organizationId);
      await user.agent.patch(`/api/v1/members/${id}`).send({ role: "admin" }).expect(403);
    }
  });

  it("is 404 for a member of another organization", async () => {
    const owner = await signUpOwner();
    const other = await signUpOwner("Theirs AB");
    const theirs = await signInAs("technician", other.organizationId);
    const id = await memberIdOf(theirs);

    await owner.agent.patch(`/api/v1/members/${id}`).send({ role: "admin" }).expect(404);
    await owner.agent.delete(`/api/v1/members/${id}`).expect(404);
    expect(await prisma.member.findUnique({ where: { id } })).toMatchObject({ role: "technician" });
  });
});

describe("DELETE /api/v1/members/:id", () => {
  it("removes a member, who is signed out but keeps their account", async () => {
    const owner = await signUpOwner();
    const technician = await signInAs("technician", owner.organizationId);

    await owner.agent.delete(`/api/v1/members/${await memberIdOf(technician)}`).expect(204);

    await technician.agent.get("/api/v1/me").expect(401);
    expect(await prisma.user.findUnique({ where: { id: technician.userId } })).not.toBeNull();
    const list = paginatedMembersSchema.parse(
      (await owner.agent.get("/api/v1/members").expect(200)).body,
    );
    expect(list.items.map((m) => m.userId)).toEqual([owner.userId]);
  });

  it("removes a customer user's access to their customer", async () => {
    const owner = await signUpOwner();
    const customer = await prisma.customer.create({
      data: { organizationId: owner.organizationId, name: "Kund AB" },
    });
    const user = await signInAs("customer", owner.organizationId, customer.id);

    await owner.agent.delete(`/api/v1/members/${await memberIdOf(user)}`).expect(204);

    expect(await prisma.customerAccess.count({ where: { userId: user.userId } })).toBe(0);
  });

  it("does not remove the last owner", async () => {
    const owner = await signUpOwner();

    const response = await owner.agent
      .delete(`/api/v1/members/${await memberIdOf(owner)}`)
      .expect(409);

    expect(codeOf(response.body)).toBe("LAST_OWNER");
    await owner.agent.get("/api/v1/me").expect(200);
  });

  it("does not let anyone remove themselves", async () => {
    const owner = await signUpOwner();
    const second = await signInAs("owner", owner.organizationId);

    await second.agent.delete(`/api/v1/members/${await memberIdOf(second)}`).expect(403);
  });

  it("lets only owners remove owners", async () => {
    const owner = await signUpOwner();
    const second = await signInAs("owner", owner.organizationId);
    const admin = await signInAs("admin", owner.organizationId);
    const secondId = await memberIdOf(second);

    await admin.agent.delete(`/api/v1/members/${secondId}`).expect(403);
    await owner.agent.delete(`/api/v1/members/${secondId}`).expect(204);
  });

  it("is forbidden to dispatchers", async () => {
    const owner = await signUpOwner();
    const dispatcher = await signInAs("dispatcher", owner.organizationId);
    const technician = await signInAs("technician", owner.organizationId);

    await dispatcher.agent.delete(`/api/v1/members/${await memberIdOf(technician)}`).expect(403);
  });
});
