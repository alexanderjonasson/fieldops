import type { WorkOrderListQuery } from "@fieldops/shared";
import type {
  Prisma,
  WorkOrderEventType,
  WorkOrderPriority,
  WorkOrderSource,
  WorkOrderStatus,
} from "../../generated/prisma/client";
import { prisma } from "../../db/client";
import { containsText } from "../../lib/search";

/**
 * Which work orders a query may touch. Always carries the actor's organization (ADR-008);
 * `assigneeId` narrows it for technicians, `customerId` for customer users.
 */
export type WorkOrderScope = { organizationId: string; assigneeId?: string; customerId?: string };

export type WorkOrderListFilter = Pick<WorkOrderListQuery, "status" | "q" | "sort"> & {
  assigneeId?: string | undefined;
  customerId?: string | undefined;
  skip: number;
  take: number;
};

export type WorkOrderChange = {
  status: WorkOrderStatus;
  assigneeId?: string;
  completedAt?: Date;
};

export type WorkOrderEventInput = {
  actorId: string;
  type: WorkOrderEventType;
  fromStatus: WorkOrderStatus;
  toStatus: WorkOrderStatus;
  assigneeId?: string;
};

export type NewWorkOrder = {
  customerId: string;
  machineId: string | null;
  createdById: string;
  title: string;
  description: string;
  priority: WorkOrderPriority;
  scheduledFor: Date | null;
  /** CUSTOMER for a service request from the portal (FO-047). Defaults to INTERNAL. */
  source?: WorkOrderSource;
};

const summaryInclude = {
  customer: { select: { id: true, name: true, address: true } },
  machine: { select: { id: true, name: true } },
  assignee: { select: { id: true, name: true } },
} satisfies Prisma.WorkOrderInclude;

export type WorkOrderRow = Prisma.WorkOrderGetPayload<{ include: typeof summaryInclude }>;

const scoped = ({ organizationId, assigneeId, customerId }: WorkOrderScope) => ({
  organizationId,
  ...(assigneeId ? { assigneeId } : {}),
  ...(customerId ? { customerId } : {}),
});

/** Title or customer name contains q; "1004" or "WO-1004" also matches the number. */
const search = (q: string): Prisma.WorkOrderWhereInput => {
  const number = /^(?:wo-?)?(\d{1,9})$/i.exec(q)?.[1];
  return {
    OR: [
      { title: containsText(q) },
      { customer: { name: containsText(q) } },
      ...(number ? [{ number: Number(number) }] : []),
    ],
  };
};

const orderBy = (sort: WorkOrderListQuery["sort"]): Prisma.WorkOrderOrderByWithRelationInput[] => {
  const direction = sort.startsWith("-") ? "desc" : "asc";
  // number is unique per organization, so it also breaks ties between equal createdAt values.
  return sort.endsWith("number")
    ? [{ number: direction }]
    : [{ createdAt: direction }, { number: direction }];
};

export const workOrderRepository = {
  async list(scope: WorkOrderScope, filter: WorkOrderListFilter) {
    // AND keeps the scope even when a filter names the same column (assignee, customer).
    const where: Prisma.WorkOrderWhereInput = {
      AND: [
        scoped(scope),
        filter.status ? { status: filter.status } : {},
        filter.assigneeId ? { assigneeId: filter.assigneeId } : {},
        filter.customerId ? { customerId: filter.customerId } : {},
        filter.q ? search(filter.q) : {},
      ],
    };
    const [items, total] = await prisma.$transaction([
      prisma.workOrder.findMany({
        where,
        include: summaryInclude,
        orderBy: orderBy(filter.sort),
        skip: filter.skip,
        take: filter.take,
      }),
      prisma.workOrder.count({ where }),
    ]);
    return { items, total };
  },

  findById(scope: WorkOrderScope, id: string): Promise<WorkOrderRow | null> {
    return prisma.workOrder.findFirst({ where: { ...scoped(scope), id }, include: summaryInclude });
  },

  /** The timeline, newest first. Call only after the order itself passed the scope check. */
  listEvents(organizationId: string, workOrderId: string) {
    return prisma.workOrderEvent.findMany({
      where: { organizationId, workOrderId },
      include: {
        actor: { select: { id: true, name: true } },
        assignee: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
    });
  },

  /** Checklist items not ticked yet: an order with any of them cannot be COMPLETED (FO-041). */
  countOpenChecklistItems(organizationId: string, workOrderId: string): Promise<number> {
    return prisma.checklistItem.count({ where: { organizationId, workOrderId, doneAt: null } });
  },

  async isTechnician(organizationId: string, userId: string): Promise<boolean> {
    const member = await prisma.member.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
      select: { role: true },
    });
    return member?.role === "technician";
  },

  /**
   * Applies a change only if the order still has `version` (ADR-010), bumps the version and logs
   * the event, all in one transaction. Returns null when someone else changed the order first.
   */
  update(
    organizationId: string,
    id: string,
    version: number,
    change: WorkOrderChange,
    event: WorkOrderEventInput,
  ): Promise<WorkOrderRow | null> {
    return prisma.$transaction(async (tx) => {
      const { count } = await tx.workOrder.updateMany({
        where: { id, organizationId, version },
        data: { ...change, version: { increment: 1 } },
      });
      if (count === 0) return null;
      await tx.workOrderEvent.create({ data: { ...event, organizationId, workOrderId: id } });
      return tx.workOrder.findUniqueOrThrow({ where: { id }, include: summaryInclude });
    });
  },

  findCustomer(organizationId: string, customerId: string) {
    return prisma.customer.findFirst({
      where: { organizationId, id: customerId },
      select: { archivedAt: true },
    });
  },

  findMachine(organizationId: string, machineId: string) {
    return prisma.machine.findFirst({
      where: { organizationId, id: machineId },
      select: {
        customerId: true,
        archivedAt: true,
        customer: { select: { archivedAt: true } },
      },
    });
  },

  /** Takes the next number, creates the order and its CREATED event in one transaction. */
  create(organizationId: string, data: NewWorkOrder): Promise<WorkOrderRow> {
    return prisma.$transaction(async (tx) => {
      // One atomic upsert: the row lock serializes concurrent creates in the same organization.
      const [counter] = await tx.$queryRaw<{ number: number }[]>`
        INSERT INTO org_counters (organization_id, next_work_order_number)
        VALUES (${organizationId}, 1002)
        ON CONFLICT (organization_id)
        DO UPDATE SET next_work_order_number = org_counters.next_work_order_number + 1
        RETURNING next_work_order_number - 1 AS number`;
      if (!counter) throw new Error("org_counters upsert returned no row");

      return tx.workOrder.create({
        data: {
          ...data,
          organizationId,
          number: counter.number,
          events: {
            create: { organizationId, actorId: data.createdById, type: "CREATED", toStatus: "NEW" },
          },
        },
        include: summaryInclude,
      });
    });
  },
};

export type WorkOrderRepository = typeof workOrderRepository;
