import { createHmac, randomUUID } from "node:crypto";
import type { DemoRole } from "@fieldops/shared";
import { hashPassword } from "better-auth/crypto";
import { prisma } from "../../db/client";
import { deleteOrganizations, insertSeedData } from "../../db/insert-seed";
import { generateSeedData, type SeedData } from "../../db/seed-data";
import { env } from "../../lib/env";
import { notFound } from "../../lib/errors";
import type { Actor } from "../../middleware/authenticate";

/** How long a demo organization lives. Older ones go the next time someone starts a demo. */
export const DEMO_LIFETIME_MS = 24 * 60 * 60 * 1000;
/** Demos kept at the same time, so they cannot fill the database. The oldest go first. */
const MAX_DEMOS = 100;
/** Enough for open orders in every status without slowing down the start. */
const DEMO_ORDERS = 150;

const closed = new Set(["COMPLETED", "INVOICED", "CANCELLED"]);

/** The candidate with the most open orders, then the most orders: the liveliest view. */
const busiest = <T extends { id: string }>(
  candidates: T[],
  data: SeedData,
  ownerOf: (order: SeedData["workOrders"][number]) => string | null,
) => {
  const score = new Map<string, number>();
  for (const order of data.workOrders) {
    const owner = ownerOf(order);
    // An open order counts as much as many closed ones.
    if (owner) score.set(owner, (score.get(owner) ?? 0) + (closed.has(order.status) ? 1 : 1000));
  }
  return [...candidates].sort((a, b) => (score.get(b.id) ?? 0) - (score.get(a.id) ?? 0))[0];
};

/**
 * The password of a demo user: derived from the server secret, so it is never stored and nobody
 * outside the server can sign in with it. Only POST /demo and /demo/switch use it.
 */
const demoPassword = (userId: string) =>
  createHmac("sha256", env.BETTER_AUTH_SECRET).update(`demo:${userId}`).digest("base64url");

/**
 * Deletes demo organizations older than 24 hours, with their users and data, and the oldest ones
 * beyond the newest `keep`. The default leaves room for the one about to be created.
 */
export const deleteExpiredDemos = async (keep = MAX_DEMOS - 1) => {
  const cutoff = new Date(Date.now() - DEMO_LIFETIME_MS);
  const demos = await prisma.demoOrganization.findMany({
    orderBy: { createdAt: "desc" },
    select: { organizationId: true, createdAt: true },
  });
  const expired = demos.filter((demo, index) => index >= keep || demo.createdAt < cutoff);
  if (expired.length === 0) return 0;
  const organizationIds = expired.map((demo) => demo.organizationId);
  // Demo users belong to their demo organization only.
  const members = await prisma.member.findMany({
    where: { organizationId: { in: organizationIds } },
    select: { userId: true },
  });
  await deleteOrganizations(
    organizationIds,
    members.map((member) => member.userId),
  );
  return organizationIds.length;
};

/** Creates a fresh demo organization and answers the ids of the three users a visitor can be. */
export const createDemoOrganization = async () => {
  const organizationId = randomUUID();
  const suffix = organizationId.slice(0, 8);
  const data = generateSeedData({
    orders: DEMO_ORDERS,
    emailDomain: `@demo-${suffix}.fieldops.test`,
  });
  const customer = busiest(
    data.customers.filter((c) => !c.archivedAt),
    data,
    (order) => order.customerId,
  );
  const customerUser = {
    id: randomUUID(),
    name: "Jonas Bergström",
    email: `jonas.bergstrom@demo-${suffix}.fieldops.test`,
    role: "customer" as const,
  };
  data.users.push(customerUser);

  const dispatcher = data.users.find((user) => user.role === "dispatcher");
  const technician = busiest(
    data.users.filter((user) => user.role === "technician"),
    data,
    (order) => order.assigneeId,
  );
  if (!customer || !dispatcher || !technician) {
    throw new Error("Demo data needs a customer, a dispatcher and a technician");
  }
  const visitors = [dispatcher, technician, customerUser];

  await prisma.organization.create({
    data: { id: organizationId, name: "Demo Service AB", slug: `demo-${suffix}` },
  });
  // Marked as a demo first, so cleanup finds it even if a later step fails.
  await prisma.demoOrganization.create({
    data: {
      organizationId,
      dispatcherId: dispatcher.id,
      technicianId: technician.id,
      customerUserId: customerUser.id,
    },
  });
  await insertSeedData(organizationId, data);
  await prisma.customerAccess.create({
    data: { organizationId, userId: customerUser.id, customerId: customer.id },
  });
  // Better Auth's email and password sign-in reads the hash from the "credential" account.
  // The other users in the demo cannot sign in.
  await prisma.account.createMany({
    data: await Promise.all(
      visitors.map(async (user) => ({
        id: randomUUID(),
        accountId: user.id,
        providerId: "credential",
        userId: user.id,
        password: await hashPassword(demoPassword(user.id)),
      })),
    ),
  });
  return { organizationId, dispatcher };
};

/** The demo user with this role in the actor's demo organization, or 404 outside a demo. */
export const demoUserFor = async (actor: Actor, role: DemoRole) => {
  const demo = await prisma.demoOrganization.findUnique({
    where: { organizationId: actor.organizationId },
  });
  if (!demo) throw notFound("Demo organization");
  const userId = {
    dispatcher: demo.dispatcherId,
    technician: demo.technicianId,
    customer: demo.customerUserId,
  }[role];
  return prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { id: true, email: true },
  });
};

/** Sign-in credentials for a demo user, for auth.api.signInEmail. */
export const demoCredentials = (user: { id: string; email: string }) => ({
  email: user.email,
  password: demoPassword(user.id),
});
