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
import { deleteOrganizations, insertSeedData } from "./insert-seed";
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

/** The seeded organization and the seeded users (their own email domain). */
const removePrevious = async () => {
  const organization = await prisma.organization.findUnique({ where: { slug: SEED_SLUG } });
  const users = await prisma.user.findMany({
    where: { email: { endsWith: SEED_EMAIL_DOMAIN } },
    select: { id: true },
  });
  await deleteOrganizations(
    organization ? [organization.id] : [],
    users.map((user) => user.id),
  );
};

const started = performance.now();
console.log(`Seeding "${SEED_SLUG}" with ${orders} work orders…`);
await removePrevious();

const data = generateSeedData({ orders });
const organizationId = crypto.randomUUID();
const hash = await hashPassword(password);

await prisma.organization.create({
  data: { id: organizationId, name: "Norrland Maskinservice AB", slug: SEED_SLUG },
});
await insertSeedData(organizationId, data);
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
