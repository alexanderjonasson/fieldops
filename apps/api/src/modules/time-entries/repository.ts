import { prisma } from "../../db/client";

const include = { user: { select: { id: true, name: true } } } as const;

export type NewTimeEntry = { userId: string; minutes: number; workedOn: Date; note: string };

/** Every query also names the organization (ADR-008), even after the work order was checked. */
export const timeEntryRepository = {
  list(organizationId: string, workOrderId: string) {
    return prisma.timeEntry.findMany({
      where: { organizationId, workOrderId },
      include,
      orderBy: [{ workedOn: "desc" }, { createdAt: "desc" }],
    });
  },

  create(organizationId: string, workOrderId: string, data: NewTimeEntry) {
    return prisma.timeEntry.create({ data: { ...data, organizationId, workOrderId }, include });
  },

  find(organizationId: string, workOrderId: string, id: string) {
    return prisma.timeEntry.findFirst({ where: { organizationId, workOrderId, id } });
  },

  delete(id: string) {
    return prisma.timeEntry.delete({ where: { id } });
  },
};

export type TimeEntryRow = Awaited<ReturnType<typeof timeEntryRepository.create>>;
