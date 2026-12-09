import type { Prisma } from "../../generated/prisma/client";
import { prisma } from "../../db/client";
import { servicedStatuses } from "../machines/repository";

/** A customer user's rows: their organization and their own customer (ADR-008). */
export type PortalScope = { organizationId: string; customerId: string };

type Page = { skip: number; take: number };

const closedStatuses = ["COMPLETED", "INVOICED", "CANCELLED"] as const;

// Only the columns the portal shows: no notes, serial numbers, assignees or time (FO-045).
const machineSelect = {
  id: true,
  name: true,
  model: true,
  workOrders: {
    where: { status: { in: [...servicedStatuses] }, completedAt: { not: null } },
    orderBy: { completedAt: "desc" },
    take: 1,
    select: { completedAt: true },
  },
  _count: { select: { workOrders: { where: { status: { notIn: [...closedStatuses] } } } } },
} satisfies Prisma.MachineSelect;

export type PortalMachineRow = Prisma.MachineGetPayload<{ select: typeof machineSelect }>;

const orderSelect = {
  id: true,
  number: true,
  title: true,
  description: true,
  status: true,
  completedAt: true,
  createdAt: true,
  updatedAt: true,
  machine: { select: { id: true, name: true } },
} satisfies Prisma.WorkOrderSelect;

export type PortalOrderRow = Prisma.WorkOrderGetPayload<{ select: typeof orderSelect }>;

const orders = ({ organizationId, customerId }: PortalScope): Prisma.WorkOrderWhereInput => ({
  organizationId,
  customerId,
});

export const portalRepository = {
  /** Archived machines are left out. */
  async listMachines(scope: PortalScope, { skip, take }: Page) {
    const where: Prisma.MachineWhereInput = { ...scope, archivedAt: null };
    const [items, total] = await prisma.$transaction([
      prisma.machine.findMany({
        where,
        select: machineSelect,
        orderBy: [{ name: "asc" }, { id: "asc" }],
        skip,
        take,
      }),
      prisma.machine.count({ where }),
    ]);
    return { items, total };
  },

  async listOrders(scope: PortalScope, { skip, take }: Page) {
    const where = orders(scope);
    const [items, total] = await prisma.$transaction([
      prisma.workOrder.findMany({
        where,
        select: orderSelect,
        orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
        skip,
        take,
      }),
      prisma.workOrder.count({ where }),
    ]);
    return { items, total };
  },

  findOrder(scope: PortalScope, id: string) {
    return prisma.workOrder.findFirst({ where: { ...orders(scope), id }, select: orderSelect });
  },
};

export type PortalRepository = typeof portalRepository;
