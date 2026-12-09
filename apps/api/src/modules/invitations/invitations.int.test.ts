import {
  customerSchema,
  invitationPreviewSchema,
  invitationSchema,
  meResponseSchema,
  paginatedCustomersSchema,
  paginatedInvitationsSchema,
  paginatedMembersSchema,
  problemDetailsSchema,
} from "@fieldops/shared";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../../app";
import { prisma } from "../../db/client";
import {
  api,
  origin,
  resetDatabase,
  signInAs,
  signUpOwner,
  type SignedIn,
} from "../../test/integration";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

const invite = async (as: SignedIn, body: Record<string, unknown>) =>
  invitationSchema.parse((await as.agent.post("/api/v1/invitations").send(body).expect(201)).body);

const createCustomer = async (as: SignedIn, name = "Nordic Bakery") =>
  customerSchema.parse((await as.agent.post("/api/v1/customers").send({ name }).expect(201)).body);

const preview = async (id: string) =>
  invitationPreviewSchema.parse((await api().get(`/api/v1/invites/${id}`).expect(200)).body);

const problem = (body: unknown) => problemDetailsSchema.parse(body);
const fieldErrors = (body: unknown) => problem(body).errors ?? [];

/** Signs up through the invitation, like the accept page does for someone new. */
const signUpWith = (id: string, name = "Ali K.") => {
  const agent = request.agent(app);
  const send = () =>
    agent
      .post(`/api/v1/invites/${id}/sign-up`)
      .set("Origin", origin)
      .send({ name, password: "a-good-password" });
  return { agent, send };
};

describe("POST and GET /api/v1/invitations", () => {
  it("creates an invitation that expires in seven days and lists it", async () => {
    const owner = await signUpOwner();

    const invitation = await invite(owner, { email: " Ali@Service.Example ", role: "technician" });
    expect(invitation).toMatchObject({
      email: "ali@service.example",
      role: "technician",
      customer: null,
    });
    const lifetime = Date.parse(invitation.expiresAt) - Date.parse(invitation.createdAt);
    expect(lifetime).toBe(7 * 24 * 60 * 60 * 1000);

    const list = paginatedInvitationsSchema.parse(
      (await owner.agent.get("/api/v1/invitations").expect(200)).body,
    );
    expect(list.items.map((item) => item.id)).toEqual([invitation.id]);
  });

  it("links a customer invitation to the customer, and checks the customer", async () => {
    const owner = await signUpOwner();
    const bakery = await createCustomer(owner);
    const old = await createCustomer(owner, "Old Mill AB");
    await owner.agent.post(`/api/v1/customers/${old.id}/archive`).expect(200);
    const other = await signUpOwner("Other Service AB");
    const theirs = await createCustomer(other, "Their Customer");

    const invitation = await invite(owner, {
      email: "jonas@bakery.example",
      role: "customer",
      customerId: bakery.id,
    });
    expect(invitation.customer).toEqual({ id: bakery.id, name: "Nordic Bakery" });

    for (const [customerId, message] of [
      [theirs.id, "Customer not found"],
      [old.id, "Customer is archived"],
    ]) {
      const response = await owner.agent
        .post("/api/v1/invitations")
        .send({ email: "someone@else.example", role: "customer", customerId })
        .expect(400);
      expect(fieldErrors(response.body)).toEqual([{ path: "customerId", message }]);
    }
  });

  it("refuses members, a second pending invitation and admins inviting owners", async () => {
    const owner = await signUpOwner();
    const admin = await signInAs("admin", owner.organizationId);
    await invite(owner, { email: "ali@service.example", role: "technician" });

    const member = await owner.agent
      .post("/api/v1/invitations")
      .send({ email: admin.email.toUpperCase(), role: "dispatcher" })
      .expect(400);
    expect(fieldErrors(member.body)).toEqual([
      { path: "email", message: "Already a member of this organization" },
    ]);

    const again = await admin.agent
      .post("/api/v1/invitations")
      .send({ email: "ali@service.example", role: "technician" })
      .expect(400);
    expect(fieldErrors(again.body)[0]?.path).toBe("email");

    const ownerByAdmin = await admin.agent
      .post("/api/v1/invitations")
      .send({ email: "new-owner@service.example", role: "owner" })
      .expect(400);
    expect(fieldErrors(ownerByAdmin.body)).toEqual([
      { path: "role", message: "Only owners can invite owners" },
    ]);
    await invite(owner, { email: "new-owner@service.example", role: "owner" });
  });

  it("refuses an email that belongs to another organization, without naming it (ADR-012)", async () => {
    const owner = await signUpOwner("Nordic Service AB");
    const other = await signUpOwner("Other Service AB");

    const response = await owner.agent
      .post("/api/v1/invitations")
      .send({ email: other.email, role: "technician" })
      .expect(400);
    expect(fieldErrors(response.body)).toEqual([
      {
        path: "email",
        message:
          "Already belongs to another organization. An account can belong to one organization.",
      },
    ]);
  });

  it("matches the email exactly, so _ is not a wildcard (FO-070)", async () => {
    const owner = await signUpOwner();
    const member = await signInAs("technician", owner.organizationId);
    // The email is "technician-…@example.test": swap a letter for _, which ILIKE would match.
    const lookalike = member.email.replace("technician", "technicia_");

    await invite(owner, { email: lookalike, role: "technician" });
  });

  it("does not let dispatchers, technicians or customer users invite or list", async () => {
    const owner = await signUpOwner();
    for (const role of ["dispatcher", "technician", "customer"] as const) {
      const user = await signInAs(role, owner.organizationId);
      await user.agent
        .post("/api/v1/invitations")
        .send({ email: "x@service.example", role: "technician" })
        .expect(403);
      await user.agent.get("/api/v1/invitations").expect(403);
    }
    await api()
      .post("/api/v1/invitations")
      .send({ email: "x@service.example", role: "technician" })
      .expect(401);
  });
});

describe("DELETE /api/v1/invitations/:id", () => {
  it("revokes: the link then shows canceled and cannot be used", async () => {
    const owner = await signUpOwner();
    const { id } = await invite(owner, { email: "ali@service.example", role: "technician" });

    await owner.agent.delete(`/api/v1/invitations/${id}`).expect(204);

    const list = paginatedInvitationsSchema.parse(
      (await owner.agent.get("/api/v1/invitations").expect(200)).body,
    );
    expect(list.total).toBe(0);
    expect((await preview(id)).status).toBe("canceled");
    const response = await signUpWith(id).send().expect(410);
    expect(problem(response.body)).toMatchObject({
      code: "INVITATION_UNAVAILABLE",
      detail: "This invitation was revoked.",
    });
  });

  it("is 404 for another organization's invitation, which stays pending", async () => {
    const owner = await signUpOwner();
    const other = await signUpOwner("Other Service AB");
    const theirs = await invite(other, { email: "ali@service.example", role: "technician" });

    await owner.agent.delete(`/api/v1/invitations/${theirs.id}`).expect(404);
    expect((await preview(theirs.id)).status).toBe("pending");
    const list = paginatedInvitationsSchema.parse(
      (await owner.agent.get("/api/v1/invitations").expect(200)).body,
    );
    expect(list.total).toBe(0);
  });
});

describe("GET /api/v1/invites/:id", () => {
  it("shows the organization, role and customer without a session", async () => {
    const owner = await signUpOwner("Nordic Service AB");
    const bakery = await createCustomer(owner);
    const { id } = await invite(owner, {
      email: "jonas@bakery.example",
      role: "customer",
      customerId: bakery.id,
    });

    expect(await preview(id)).toEqual({
      id,
      organizationName: "Nordic Service AB",
      email: "jonas@bakery.example",
      role: "customer",
      customerName: "Nordic Bakery",
      status: "pending",
    });
    await api().get("/api/v1/invites/no-such-invitation").expect(404);
  });

  it("says expired after seven days, and an expired link cannot be used", async () => {
    const owner = await signUpOwner();
    const { id } = await invite(owner, { email: "ali@service.example", role: "technician" });
    await prisma.invitation.update({
      where: { id },
      data: { expiresAt: new Date(Date.now() - 1) },
    });

    expect((await preview(id)).status).toBe("expired");
    const response = await signUpWith(id).send().expect(410);
    expect(problem(response.body).detail).toBe("This invitation has expired.");
    // An expired invitation no longer blocks a new one for the same email.
    await invite(owner, { email: "ali@service.example", role: "technician" });
  });
});

describe("POST /api/v1/invites/:id/sign-up", () => {
  it("creates the account, joins the organization and signs in", async () => {
    const owner = await signUpOwner("Nordic Service AB");
    const { id } = await invite(owner, { email: "ali@service.example", role: "technician" });

    const { agent, send } = signUpWith(id);
    const me = meResponseSchema.parse((await send().expect(201)).body);
    expect(me).toMatchObject({
      user: { name: "Ali K.", email: "ali@service.example" },
      organization: { name: "Nordic Service AB" },
      role: "technician",
      customerId: null,
    });
    await agent.get("/api/v1/me").expect(200);

    expect((await preview(id)).status).toBe("accepted");
    const again = await signUpWith(id).send().expect(410);
    expect(problem(again.body).detail).toBe("This invitation has already been used.");
  });

  it("links a customer user to their customer, who then sees only that customer", async () => {
    const owner = await signUpOwner();
    const bakery = await createCustomer(owner);
    await createCustomer(owner, "Lund Café");
    const { id } = await invite(owner, {
      email: "jonas@bakery.example",
      role: "customer",
      customerId: bakery.id,
    });

    const { agent, send } = signUpWith(id, "Jonas B.");
    const me = meResponseSchema.parse((await send().expect(201)).body);
    expect(me).toMatchObject({ role: "customer", customerId: bakery.id });

    const customers = paginatedCustomersSchema.parse(
      (await agent.get("/api/v1/customers").expect(200)).body,
    );
    expect(customers.items.map((customer) => customer.id)).toEqual([bakery.id]);

    const members = paginatedMembersSchema.parse(
      (await owner.agent.get("/api/v1/members?role=customer").expect(200)).body,
    );
    expect(members.items).toEqual([
      expect.objectContaining({
        name: "Jonas B.",
        customer: { id: bakery.id, name: "Nordic Bakery" },
      }),
    ]);
  });

  it("asks to sign in when the email already has an account, and keeps the invitation", async () => {
    const owner = await signUpOwner();
    const other = await signUpOwner("Other Service AB");
    // An invitation from before the account existed (creating it now is refused, ADR-012).
    const { id } = await invite(owner, { email: "ali@service.example", role: "technician" });
    await prisma.invitation.update({ where: { id }, data: { email: other.email } });

    const response = await signUpWith(id).send().expect(400);
    expect(fieldErrors(response.body)).toEqual([
      { path: "email", message: "This email already has an account. Sign in to accept." },
    ]);
    expect((await preview(id)).status).toBe("pending");
  });

  it("needs a trusted origin and a valid password", async () => {
    const owner = await signUpOwner();
    const { id } = await invite(owner, { email: "ali@service.example", role: "technician" });

    await api()
      .post(`/api/v1/invites/${id}/sign-up`)
      .send({ name: "Ali", password: "a-good-password" })
      .expect(403);
    const short = await api()
      .post(`/api/v1/invites/${id}/sign-up`)
      .set("Origin", origin)
      .send({ name: "Ali", password: "short" })
      .expect(400);
    expect(fieldErrors(short.body).map((error) => error.path)).toEqual(["password"]);
  });
});

describe("POST /api/v1/invites/:id/accept", () => {
  it("refuses a user who already belongs to an organization, and keeps the invitation (ADR-012)", async () => {
    const owner = await signUpOwner("Nordic Service AB");
    const existing = await signUpOwner("Ali's Own AB");
    // Creating it is refused now, so this is an invitation from before the rule, or a race.
    const { id } = await invite(owner, { email: "ali@service.example", role: "dispatcher" });
    await prisma.invitation.update({ where: { id }, data: { email: existing.email } });

    const response = await existing.agent
      .post(`/api/v1/invites/${id}/accept`)
      .set("Origin", origin)
      .expect(403);
    expect(problem(response.body).detail).toBe(
      "You already belong to an organization. An account can belong to one.",
    );
    const me = meResponseSchema.parse((await existing.agent.get("/api/v1/me").expect(200)).body);
    expect(me.organization.name).toBe("Ali's Own AB");
    expect((await preview(id)).status).toBe("pending");
  });

  it("refuses another user's invitation and leaves it pending", async () => {
    const owner = await signUpOwner();
    const someoneElse = await signUpOwner("Other Service AB");
    const { id } = await invite(owner, { email: "ali@service.example", role: "technician" });

    const response = await someoneElse.agent
      .post(`/api/v1/invites/${id}/accept`)
      .set("Origin", origin)
      .expect(403);
    expect(problem(response.body).detail).toBe(
      "This invitation is for ali@service.example. Sign in with that email to accept it.",
    );
    expect((await preview(id)).status).toBe("pending");
  });

  it("needs a session", async () => {
    const owner = await signUpOwner();
    const { id } = await invite(owner, { email: "ali@service.example", role: "technician" });
    await api().post(`/api/v1/invites/${id}/accept`).set("Origin", origin).expect(401);
  });
});
