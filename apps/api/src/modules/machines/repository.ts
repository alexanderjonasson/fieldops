import { Prisma } from "../../generated/prisma/client";
import { prisma } from "../../db/client";
import { containsText, escapeLike } from "../../lib/search";

/**
 * Which machines a query may touch. Always carries the actor's organization (ADR-008);
 * `customerId` narrows it for users with the customer role.
 */
export type MachineScope = { organizationId: string; customerId?: string };

export type MachineData = {
  customerId: string;
  name: string;
  model: string | null;
  serialNumber: string | null;
  location: string | null;
  installedOn: Date | null;
  notes: string | null;
  hourMeter: number | null;
  nextServiceHours: number | null;
};

export type MachineListFilter = {
  q?: string | undefined;
  customerId?: string | undefined;
  includeArchived: boolean;
  skip: number;
  take: number;
};

/** Statuses that count as a finished service. */
export const servicedStatuses = ["COMPLETED", "INVOICED"] as const;
/** Statuses that no longer count as open. */
const closedStatuses = ["COMPLETED", "INVOICED", "CANCELLED"] as const;

const machineInclude = {
  customer: { select: { id: true, name: true } },
  // The latest finished order gives lastServiceAt.
  workOrders: {
    where: { status: { in: [...servicedStatuses] }, completedAt: { not: null } },
    orderBy: { completedAt: "desc" },
    take: 1,
    select: { completedAt: true },
  },
} satisfies Prisma.MachineInclude;

export type MachineRow = Prisma.MachineGetPayload<{ include: typeof machineInclude }>;

const scoped = ({ organizationId, customerId }: MachineScope): Prisma.MachineWhereInput => ({
  organizationId,
  ...(customerId ? { customerId } : {}),
});

const search = (q: string): Prisma.MachineWhereInput => ({
  OR: (["name", "model", "serialNumber"] as const).map((field) => ({
    [field]: containsText(q),
  })),
});

/** Thrown when the serial number is already used in the organization. */
export class DuplicateSerialNumber extends Error {}

/** Turns the unique (organization, serial number) violation into DuplicateSerialNumber. */
const uniqueSerial = async <T>(write: Promise<T>): Promise<T> => {
  try {
    return await write;
  } catch (error) {
    // machines has one unique constraint besides the primary key, so P2002 means the serial.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new DuplicateSerialNumber();
    }
    throw error;
  }
};

export const machineRepository = {
  async list(scope: MachineScope, filter: MachineListFilter) {
    // AND keeps the scope even when the filter names the same column (customer).
    const where: Prisma.MachineWhereInput = {
      AND: [
        scoped(scope),
        filter.customerId ? { customerId: filter.customerId } : {},
        filter.includeArchived ? {} : { archivedAt: null },
        filter.q ? search(filter.q) : {},
      ],
    };
    const [items, total] = await prisma.$transaction([
      prisma.machine.findMany({
        where,
        include: machineInclude,
        orderBy: [{ name: "asc" }, { id: "asc" }],
        skip: filter.skip,
        take: filter.take,
      }),
      prisma.machine.count({ where }),
    ]);
    return { items, total };
  },

  findById(scope: MachineScope, id: string): Promise<MachineRow | null> {
    return prisma.machine.findFirst({ where: { ...scoped(scope), id }, include: machineInclude });
  },

  countOpenOrders(organizationId: string, machineId: string): Promise<number> {
    return prisma.workOrder.count({
      where: { organizationId, machineId, status: { notIn: [...closedStatuses] } },
    });
  },

  /** Open and closed: any order ties the machine to its customer (FO-067). */
  countOrders(organizationId: string, machineId: string): Promise<number> {
    return prisma.workOrder.count({ where: { organizationId, machineId } });
  },

  /** "ABC-1" and "abc-1" are the same serial number (FO-069). The unique index is exact only. */
  async serialTaken(organizationId: string, serialNumber: string, exceptId?: string) {
    // shortcut: check then write, so two simultaneous requests can both pass; a unique index on
    // lower(serial_number) closes that, if it ever matters
    const count = await prisma.machine.count({
      where: {
        organizationId,
        // equals + insensitive is ILIKE, so % and _ must be escaped.
        serialNumber: { equals: escapeLike(serialNumber), mode: "insensitive" },
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
    });
    return count > 0;
  },

  /** For create and update: the customer must be in the organization and not archived. */
  findCustomer(organizationId: string, customerId: string) {
    return prisma.customer.findFirst({
      where: { organizationId, id: customerId },
      select: { archivedAt: true },
    });
  },

  create(organizationId: string, data: MachineData): Promise<MachineRow> {
    return uniqueSerial(
      prisma.machine.create({ data: { ...data, organizationId }, include: machineInclude }),
    );
  },

  /** Returns null when the machine is not in the organization, so it reads as "not found". */
  async update(
    organizationId: string,
    id: string,
    data: Partial<MachineData>,
  ): Promise<MachineRow | null> {
    const { count } = await uniqueSerial(
      prisma.machine.updateMany({ where: { organizationId, id }, data }),
    );
    return count === 0 ? null : this.findById({ organizationId }, id);
  },

  /** Archives or restores. Archiving an archived machine keeps the first archivedAt. */
  async setArchived(organizationId: string, id: string, archived: boolean): Promise<MachineRow> {
    await prisma.machine.updateMany({
      where: { organizationId, id, archivedAt: archived ? null : { not: null } },
      data: { archivedAt: archived ? new Date() : null },
    });
    return prisma.machine.findFirstOrThrow({
      where: { organizationId, id },
      include: machineInclude,
    });
  },

  /**
   * A machine's work orders, newest first. `assigneeId` narrows it for technicians, who only
   * see their own orders everywhere else too. Call only after the machine passed the scope check.
   */
  async history(
    organizationId: string,
    machineId: string,
    page: { skip: number; take: number; assigneeId?: string },
  ) {
    const where: Prisma.WorkOrderWhereInput = {
      organizationId,
      machineId,
      ...(page.assigneeId ? { assigneeId: page.assigneeId } : {}),
    };
    const [items, total] = await prisma.$transaction([
      prisma.workOrder.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { number: "desc" }],
        skip: page.skip,
        take: page.take,
        select: {
          id: true,
          number: true,
          title: true,
          status: true,
          createdAt: true,
          completedAt: true,
          assignee: { select: { id: true, name: true } },
          checklist: { select: { doneAt: true } },
          timeEntries: { select: { minutes: true } },
        },
      }),
      prisma.workOrder.count({ where }),
    ]);
    return { items, total };
  },
};

export type MachineRepository = typeof machineRepository;
