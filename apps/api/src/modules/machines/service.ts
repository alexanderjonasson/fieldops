import type {
  CreateMachineInput,
  Machine,
  MachineDetail,
  MachineHistoryItem,
  MachineHistoryQuery,
  MachineListQuery,
  Paginated,
  UpdateMachineInput,
} from "@fieldops/shared";
import { notFound, validationFailed } from "../../lib/errors";
import type { Actor } from "../../middleware/authenticate";
import { assertCan } from "../auth/permissions";
import { formatNumber } from "../work-orders/service";
import {
  DuplicateSerialNumber,
  machineRepository,
  type MachineData,
  type MachineRepository,
  type MachineRow,
  type MachineScope,
} from "./repository";

/** DATE columns come back as UTC midnight: the first 10 characters are the plain date. */
const toPlainDate = (date: Date | null) => date?.toISOString().slice(0, 10) ?? null;

export const toMachine = (row: MachineRow): Machine => ({
  id: row.id,
  customer: row.customer,
  name: row.name,
  model: row.model,
  serialNumber: row.serialNumber,
  location: row.location,
  installedOn: toPlainDate(row.installedOn),
  notes: row.notes,
  hourMeter: row.hourMeter,
  nextServiceHours: row.nextServiceHours,
  lastServiceAt: row.workOrders[0]?.completedAt?.toISOString() ?? null,
  archivedAt: row.archivedAt?.toISOString() ?? null,
  createdAt: row.createdAt.toISOString(),
});

/** An empty optional field clears it: stored as null, not "". */
const blankToNull = (value: string | undefined) => (value ? value : null);

const optionalText = ["model", "serialNumber", "location", "notes"] as const;

/** Only the fields that were sent, so a PATCH leaves the others alone. */
const toData = (input: UpdateMachineInput): Partial<MachineData> => {
  const data: Partial<MachineData> = {};
  if (input.customerId !== undefined) data.customerId = input.customerId;
  if (input.name !== undefined) data.name = input.name;
  for (const field of optionalText) {
    if (input[field] !== undefined) data[field] = blankToNull(input[field]);
  }
  if (input.installedOn !== undefined) {
    data.installedOn = input.installedOn ? new Date(input.installedOn) : null;
  }
  for (const field of ["hourMeter", "nextServiceHours"] as const) {
    if (input[field] !== undefined) data[field] = input[field] ? Number(input[field]) : null;
  }
  return data;
};

const machineHasOrders = "Machine has work orders and cannot move to another customer";

const serialInUse = () =>
  validationFailed([{ path: "serialNumber", message: "Serial number is already in use" }]);

export const createMachineService = (repository: MachineRepository) => {
  /**
   * Customer users only see their own customer's machines. Without a linked customer they see
   * nothing, and the scope matches no row.
   */
  const scopeFor = (actor: Actor): MachineScope | null => {
    if (actor.role !== "customer") return { organizationId: actor.organizationId };
    return actor.customerId
      ? { organizationId: actor.organizationId, customerId: actor.customerId }
      : null;
  };

  const find = async (actor: Actor, id: string) => {
    assertCan(actor.role, { machine: ["read"] });
    const scope = scopeFor(actor);
    const row = scope ? await repository.findById(scope, id) : null;
    if (!row) throw notFound("Machine");
    return row;
  };

  /** For writes: staff see the whole organization. */
  const findInOrganization = async (actor: Actor, id: string) => {
    const row = await repository.findById({ organizationId: actor.organizationId }, id);
    if (!row) throw notFound("Machine");
    return row;
  };

  /** Another organization's customer gets the same answer as one that does not exist. */
  const checkCustomer = async (organizationId: string, customerId: string) => {
    const customer = await repository.findCustomer(organizationId, customerId);
    if (!customer) throw validationFailed([{ path: "customerId", message: "Customer not found" }]);
    if (customer.archivedAt) {
      throw validationFailed([{ path: "customerId", message: "Customer is archived" }]);
    }
  };

  return {
    async list(actor: Actor, query: MachineListQuery): Promise<Paginated<Machine>> {
      assertCan(actor.role, { machine: ["read"] });
      const { page, pageSize } = query;
      const scope = scopeFor(actor);
      const { items, total } = scope
        ? await repository.list(scope, {
            q: query.q,
            customerId: query.customerId,
            includeArchived: query.includeArchived,
            skip: (page - 1) * pageSize,
            take: pageSize,
          })
        : { items: [], total: 0 };
      return { items: items.map(toMachine), page, pageSize, total };
    },

    async get(actor: Actor, id: string): Promise<MachineDetail> {
      const row = await find(actor, id);
      const openOrderCount = await repository.countOpenOrders(actor.organizationId, id);
      return { ...toMachine(row), openOrderCount };
    },

    async history(
      actor: Actor,
      id: string,
      query: MachineHistoryQuery,
    ): Promise<Paginated<MachineHistoryItem>> {
      await find(actor, id);
      const { page, pageSize } = query;
      const { items, total } = await repository.history(actor.organizationId, id, {
        skip: (page - 1) * pageSize,
        take: pageSize,
        ...(actor.role === "technician" ? { assigneeId: actor.userId } : {}),
      });
      return {
        items: items.map((order) => ({
          id: order.id,
          number: formatNumber(order.number),
          title: order.title,
          status: order.status,
          assignee: order.assignee,
          createdAt: order.createdAt.toISOString(),
          completedAt: order.completedAt?.toISOString() ?? null,
          totalMinutes: order.timeEntries.reduce((sum, entry) => sum + entry.minutes, 0),
          checklist: {
            done: order.checklist.filter((item) => item.doneAt).length,
            total: order.checklist.length,
          },
        })),
        page,
        pageSize,
        total,
      };
    },

    async create(actor: Actor, input: CreateMachineInput): Promise<Machine> {
      assertCan(actor.role, { machine: ["create"] });
      await checkCustomer(actor.organizationId, input.customerId);
      const data = {
        model: null,
        serialNumber: null,
        location: null,
        installedOn: null,
        notes: null,
        hourMeter: null,
        nextServiceHours: null,
        ...toData(input),
      };
      if (
        data.serialNumber &&
        (await repository.serialTaken(actor.organizationId, data.serialNumber))
      ) {
        throw serialInUse();
      }
      try {
        return toMachine(
          await repository.create(actor.organizationId, {
            ...data,
            customerId: input.customerId,
            name: input.name,
          }),
        );
      } catch (error) {
        if (error instanceof DuplicateSerialNumber) throw serialInUse();
        throw error;
      }
    },

    async update(actor: Actor, id: string, input: UpdateMachineInput): Promise<Machine> {
      assertCan(actor.role, { machine: ["update"] });
      // Check the machine first, so another organization's machine is a 404 before any field error.
      const current = await repository.findById({ organizationId: actor.organizationId }, id);
      if (!current) throw notFound("Machine");
      if (input.customerId !== undefined && input.customerId !== current.customer.id) {
        await checkCustomer(actor.organizationId, input.customerId);
        // Its orders belong to the old customer: moving it would mix two customers' data.
        if ((await repository.countOrders(actor.organizationId, id)) > 0) {
          throw validationFailed([{ path: "customerId", message: machineHasOrders }]);
        }
      }
      const data = toData(input);
      if (
        data.serialNumber &&
        (await repository.serialTaken(actor.organizationId, data.serialNumber, id))
      ) {
        throw serialInUse();
      }
      try {
        const row = await repository.update(actor.organizationId, id, data);
        if (!row) throw notFound("Machine");
        return toMachine(row);
      } catch (error) {
        if (error instanceof DuplicateSerialNumber) throw serialInUse();
        throw error;
      }
    },

    /** Hides the machine from lists and the work order picker. Its history stays (US-10). */
    async archive(actor: Actor, id: string): Promise<Machine> {
      assertCan(actor.role, { machine: ["archive"] });
      await findInOrganization(actor, id);
      return toMachine(await repository.setArchived(actor.organizationId, id, true));
    },

    /** An archived customer's machine stays archived until the customer is restored. */
    async restore(actor: Actor, id: string): Promise<Machine> {
      assertCan(actor.role, { machine: ["archive"] });
      const row = await findInOrganization(actor, id);
      if (row.archivedAt) await checkCustomer(actor.organizationId, row.customer.id);
      return toMachine(await repository.setArchived(actor.organizationId, id, false));
    },
  };
};

export const machineService = createMachineService(machineRepository);
