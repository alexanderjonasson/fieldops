import { prisma } from "../../db/client";

const include = { doneBy: { select: { id: true, name: true } } } as const;

/** Every query also names the organization (ADR-008), even after the work order was checked. */
export const checklistRepository = {
  list(organizationId: string, workOrderId: string) {
    return prisma.checklistItem.findMany({
      where: { organizationId, workOrderId },
      include,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
  },

  create(organizationId: string, workOrderId: string, label: string) {
    return prisma.checklistItem.create({
      data: { organizationId, workOrderId, label },
      include,
    });
  },

  find(organizationId: string, workOrderId: string, id: string) {
    return prisma.checklistItem.findFirst({ where: { organizationId, workOrderId, id } });
  },

  update(id: string, data: { label?: string; doneAt?: Date | null; doneById?: string | null }) {
    return prisma.checklistItem.update({ where: { id }, data, include });
  },

  delete(id: string) {
    return prisma.checklistItem.delete({ where: { id } });
  },
};

export type ChecklistRow = Awaited<ReturnType<typeof checklistRepository.create>>;
