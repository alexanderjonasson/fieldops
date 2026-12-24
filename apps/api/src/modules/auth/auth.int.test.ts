import { meResponseSchema } from "@fieldops/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../db/client";
import { api, origin, resetDatabase, signInAs, signUpOwner } from "../../test/integration";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

describe("POST /api/v1/sign-up", () => {
  it("creates the user and the organization, and signs the owner in", async () => {
    const owner = await signUpOwner("Acme Service AB");

    const response = await owner.agent.get("/api/v1/me").expect(200);
    const me = meResponseSchema.parse(response.body);

    expect(me.role).toBe("owner");
    expect(me.organization).toMatchObject({ id: owner.organizationId, name: "Acme Service AB" });
    expect(me.user.email).toBe(owner.email);
  });

  it("sets an HTTP-only session cookie", async () => {
    const response = await api()
      .post("/api/v1/sign-up")
      .set("Origin", origin)
      .send({
        name: "Ada",
        email: "ada@example.test",
        password: "long-enough-password",
        organizationName: "Ada AB",
      })
      .expect(201);

    const cookie = String(response.headers["set-cookie"]);
    expect(cookie).toContain("better-auth.session_token=");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
  });

  it("answers VALIDATION_FAILED on email when the address is taken", async () => {
    const owner = await signUpOwner();

    const response = await api()
      .post("/api/v1/sign-up")
      .set("Origin", origin)
      .send({
        name: "Copycat",
        email: owner.email,
        password: "long-enough-password",
        organizationName: "Other AB",
      })
      .expect(400);

    expect(response.body).toMatchObject({
      code: "VALIDATION_FAILED",
      errors: [{ path: "email", message: "Email is already in use" }],
    });
  });
});

describe("GET /api/v1/me", () => {
  it("gives a member the role and organization of their own membership", async () => {
    const owner = await signUpOwner("Org A");
    await signUpOwner("Org B");
    const dispatcher = await signInAs("dispatcher", owner.organizationId);

    const response = await dispatcher.agent.get("/api/v1/me").expect(200);

    expect(response.body).toMatchObject({
      role: "dispatcher",
      organization: { id: owner.organizationId, name: "Org A", isDemo: false },
    });
  });

  it("answers 401 after sign-out", async () => {
    const owner = await signUpOwner();

    await owner.agent.post("/api/auth/sign-out").set("Origin", origin).expect(200);

    const response = await owner.agent.get("/api/v1/me").expect(401);
    expect(response.body).toMatchObject({ code: "UNAUTHENTICATED" });
  });
});

describe("/api/auth", () => {
  it("signs in with the right password only", async () => {
    const owner = await signUpOwner();
    const signIn = (password: string) =>
      api()
        .post("/api/auth/sign-in/email")
        .set("Origin", origin)
        .send({ email: owner.email, password });

    await signIn("not-the-password").expect(401);
    await signIn("integration-test-password").expect(200);
  });

  it("does not expose Better Auth endpoints the web app does not use", async () => {
    const owner = await signUpOwner();
    const customer = await signInAs("customer", owner.organizationId);

    await customer.agent
      .get("/api/auth/organization/list-members")
      .query({ organizationId: owner.organizationId })
      .expect(404);
    await customer.agent.get("/api/auth/organization/get-full-organization").expect(404);
    await api()
      .post("/api/auth/sign-up/email")
      .set("Origin", origin)
      .send({ name: "Eve", email: "eve@example.test", password: "long-enough-password" })
      .expect(404);
  });
});
