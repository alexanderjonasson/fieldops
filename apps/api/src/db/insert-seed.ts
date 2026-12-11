import { prisma } from "./client";
import type { SeedData } from "./seed-data";

/** createMany in chunks, so 10 000+ rows stay under Postgres' parameter limit. */
const inChunks = async <T>(rows: T[], write: (chunk: T[]) => Promise<unknown>) => {
  for (let start = 0; start < rows.length; start += 1000) {
    await write(rows.slice(start, start + 1000));
  }
};

/**
 * Writes generated data into an organization that already exists: users and their memberships,
 * customers, machines, work orders with events, checklists and time, and the number counter.
 * No passwords: the caller adds a credential account for each user who should sign in. Used by
 * the dev seed (FO-056) and demo organizations (FO-050).
 */
export const insertSeedData = async (organizationId: string, data: SeedData) => {
  await prisma.user.createMany({
    data: data.users.map(({ id, name, email }) => ({ id, name, email, emailVerified: true })),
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
};

/**
 * Deletes organizations with everything in them, and the given users. Work orders, customers,
 * machines and customer invitations go first: their foreign keys block a plain cascade.
 */
export const deleteOrganizations = async (organizationIds: string[], userIds: string[]) => {
  const where = { organizationId: { in: organizationIds } };
  await prisma.$transaction([
    prisma.timeEntry.deleteMany({ where }),
    prisma.workOrder.deleteMany({ where }),
    prisma.customerAccess.deleteMany({ where }),
    prisma.machine.deleteMany({ where }),
    // A customer invitation points at its customer without a cascade.
    prisma.invitationCustomer.deleteMany({ where: { customer: where } }),
    prisma.customer.deleteMany({ where }),
    prisma.organization.deleteMany({ where: { id: { in: organizationIds } } }),
    prisma.user.deleteMany({ where: { id: { in: userIds } } }),
  ]);
};
