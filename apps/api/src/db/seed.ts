// FO-056: fills a local database with one realistic organization for development and the
// performance script.
//
//   npm run db:seed                 # 1 000 work orders
//   SEED_ORDERS=5000 npm run db:seed
//
// Sign in as any seeded user (docs/performance.md lists them) with SEED_PASSWORD, by default
// "fieldops-seed". Running it again replaces the seeded organization and leaves all other data
// alone. It refuses any database that is not on localhost.

import { hashPassword } from "better-auth/crypto";
import { env } from "../lib/env";
import { prisma } from "./client";
import { generateSeedData, SEED_EMAIL_DOMAIN } from "./seed-data";

export const SEED_SLUG = "seed-nordic-service";
const orders = Number(process.env.SEED_ORDERS ?? 1000);
const password = process.env.SEED_PASSWORD ?? "fieldops-seed";

const host = new URL(env.DATABASE_URL).hostname;
if (!["localhost", "127.0.0.1", "[::1]"].includes(host) || env.NODE_ENV === "production") {
  console.error(`Refusing to seed the database on ${host}: the seed only runs against localhost.`);
  process.exit(1);
}
if (!Number.isInteger(orders) || orders < 1 || orders > 100_000) {
  console.error("SEED_ORDERS must be a whole number from 1 to 100 000.");
  process.exit(1);
}

/**
 * Deletes the seeded organization and the seeded users (their own email domain). Work orders,
 * customers and machines go first: their foreign keys block a plain cascade.
 */
const removePrevious = async () => {
  const organization = await prisma.organization.findUnique({ where: { slug: SEED_SLUG } });
  const where = { organizationId: organization?.id ?? "" };
  await prisma.$transaction([
    prisma.timeEntry.deleteMany({ where }),
    prisma.workOrder.deleteMany({ where }),
    prisma.machine.deleteMany({ where }),
    prisma.customer.deleteMany({ where }),
    prisma.organization.deleteMany({ where: { slug: SEED_SLUG } }),
    prisma.user.deleteMany({ where: { email: { endsWith: SEED_EMAIL_DOMAIN } } }),
  ]);
};

/** createMany in chunks, so 10 000+ rows stay under Postgres' parameter limit. */
const inChunks = async <T>(rows: T[], write: (chunk: T[]) => Promise<unknown>) => {
  for (let start = 0; start < rows.length; start += 1000) {
    await write(rows.slice(start, start + 1000));
  }
};

const started = performance.now();
console.log(`Seeding "${SEED_SLUG}" with ${orders} work orders…`);
await removePrevious();

const data = generateSeedData({ orders });
const organizationId = crypto.randomUUID();
const hash = await hashPassword(password);

await prisma.organization.create({
  data: { id: organizationId, name: "Nordic Service AB", slug: SEED_SLUG },
});
await prisma.user.createMany({
  data: data.users.map(({ id, name, email }) => ({ id, name, email, emailVerified: true })),
});
// Better Auth's email and password sign-in reads the hash from the "credential" account.
await prisma.account.createMany({
  data: data.users.map((user) => ({
    id: crypto.randomUUID(),
    accountId: user.id,
    providerId: "credential",
    userId: user.id,
    password: hash,
  })),
});
await prisma.member.createMany({
  data: data.users.map((user) => ({
    id: crypto.randomUUID(),
    organizationId,
    userId: user.id,
    role: user.role,
  })),
});
await prisma.customer.createMany({
  data: data.customers.map((customer) => ({ ...customer, organizationId })),
});
await prisma.machine.createMany({
  data: data.machines.map((machine) => ({ ...machine, organizationId })),
});

const orderRows = data.workOrders.map(
  ({ events: _events, checklist: _checklist, timeEntries: _time, ...order }) => ({
    ...order,
    organizationId,
  }),
);
await inChunks(orderRows, (chunk) => prisma.workOrder.createMany({ data: chunk }));
await inChunks(
  data.workOrders.flatMap((order) =>
    order.events.map((event) => ({ ...event, organizationId, workOrderId: order.id })),
  ),
  (chunk) => prisma.workOrderEvent.createMany({ data: chunk }),
);
await inChunks(
  data.workOrders.flatMap((order) =>
    order.checklist.map((item, i) => ({
      ...item,
      organizationId,
      workOrderId: order.id,
      // Keeps the checklist order: items are listed by createdAt.
      createdAt: new Date(order.createdAt.getTime() + i),
    })),
  ),
  (chunk) => prisma.checklistItem.createMany({ data: chunk }),
);
await inChunks(
  data.workOrders.flatMap((order) =>
    order.timeEntries.map((entry) => ({ ...entry, organizationId, workOrderId: order.id })),
  ),
  (chunk) => prisma.timeEntry.createMany({ data: chunk }),
);
// The next order created in the app continues after the seeded numbers.
await prisma.orgCounter.create({
  data: { organizationId, nextWorkOrderNumber: 1001 + data.workOrders.length },
});

const counts = new Map<string, number>();
for (const order of data.workOrders) counts.set(order.status, (counts.get(order.status) ?? 0) + 1);
const byStatus = [...counts].map(([status, count]) => `${status} ${count}`);
console.log(
  [
    `Done in ${((performance.now() - started) / 1000).toFixed(1)} s:`,
    `${data.users.length} users, ${data.customers.length} customers, ${data.machines.length} machines,`,
    `${data.workOrders.length} work orders (${byStatus.join(", ")}).`,
    `Sign in as ${data.users.find((user) => user.role === "dispatcher")?.email} (dispatcher)`,
    `or any user in docs/performance.md, password "${password}".`,
  ].join("\n"),
);
await prisma.$disconnect();
