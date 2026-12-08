import { randomUUID } from "node:crypto";
import type { Role } from "@fieldops/shared";
import request from "supertest";
import { app } from "../app";
import { auth } from "../auth";
import { prisma } from "../db/client";
import { env } from "../lib/env";

/** Helpers for *.int.test.ts files, which run against a real Postgres (npm run test:integration). */

/** Browsers send Origin on POST; our auth routes reject requests without a trusted one. */
export const origin = env.WEB_ORIGIN;

export const api = () => request(app);

/** Empties every table except Prisma's migration history. Call it in beforeEach. */
export async function resetDatabase() {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length === 0) return;
  const names = tables.map(({ tablename }) => `"public"."${tablename}"`).join(", ");
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${names} RESTART IDENTITY CASCADE`);
}

const password = "integration-test-password";
let counter = 0;
const uniqueEmail = (role: string) =>
  `${role}-${++counter}-${randomUUID().slice(0, 8)}@example.test`;

export type SignedIn = {
  /** Keeps the session cookie between requests, like a browser. */
  agent: ReturnType<typeof request.agent>;
  userId: string;
  organizationId: string;
  email: string;
};

/** A new organization with its owner, signed in through POST /api/v1/sign-up. */
export async function signUpOwner(organizationName = "Test Org"): Promise<SignedIn> {
  const agent = request.agent(app);
  const email = uniqueEmail("owner");
  const response = await agent
    .post("/api/v1/sign-up")
    .set("Origin", origin)
    .send({ name: "Test Owner", email, password, organizationName })
    .expect(201);
  const { userId } = response.body as { userId: string };
  const member = await prisma.member.findFirstOrThrow({ where: { userId } });
  return { agent, userId, organizationId: member.organizationId, email };
}

/**
 * A user with `role` in an existing organization, signed in through Better Auth. A customer
 * user gets CustomerAccess to `customerId` when it is given.
 */
export async function signInAs(
  role: Role,
  organizationId: string,
  customerId?: string,
): Promise<SignedIn> {
  const email = uniqueEmail(role);
  const { user } = await auth.api.signUpEmail({ body: { name: `Test ${role}`, email, password } });
  await prisma.member.create({ data: { id: randomUUID(), organizationId, userId: user.id, role } });
  if (customerId) {
    await prisma.customerAccess.create({ data: { organizationId, userId: user.id, customerId } });
  }

  const agent = request.agent(app);
  await agent
    .post("/api/auth/sign-in/email")
    .set("Origin", origin)
    .send({ email, password })
    .expect(200);
  return { agent, userId: user.id, organizationId, email };
}
