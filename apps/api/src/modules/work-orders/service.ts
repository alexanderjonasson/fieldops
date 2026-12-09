import type {
  AssignWorkOrderInput,
  createWorkOrderInputSchema,
  Paginated,
  TransitionWorkOrderInput,
  WorkOrder,
  WorkOrderEvent,
  WorkOrderListQuery,
  WorkOrderSummary,
} from "@fieldops/shared";
import { nextStatus } from "@fieldops/shared";
import type { z } from "zod";
import {
  forbidden,
  invalidTransition,
  notFound,
  validationFailed,
  versionConflict,
} from "../../lib/errors";
import type { Actor } from "../../middleware/authenticate";
import { assertCan } from "../auth/permissions";
import {
  workOrderRepository,
  type WorkOrderRepository,
  type WorkOrderRow,
  type WorkOrderScope,
} from "./repository";

/** The parsed body, with defaults applied (priority NORMAL, description ""). */
type CreateInput = z.output<typeof createWorkOrderInputSchema>;

export const formatNumber = (number: number) => `WO-${number}`;

export const toSummary = (row: WorkOrderRow): WorkOrderSummary => ({
  id: row.id,
  number: formatNumber(row.number),
  title: row.title,
  status: row.status,
  priority: row.priority,
  customer: row.customer,
  machine: row.machine,
  assignee: row.assignee,
  scheduledFor: row.scheduledFor?.toISOString() ?? null,
  createdAt: row.createdAt.toISOString(),
});

// Reassigning keeps the status; finished or cancelled orders cannot be reassigned.
const reassignable = new Set(["ASSIGNED", "IN_PROGRESS", "WAITING_FOR_PARTS"]);

export const toWorkOrder = (row: WorkOrderRow): WorkOrder => ({
  ...toSummary(row),
  description: row.description,
  source: row.source,
  version: row.version,
  completedAt: row.completedAt?.toISOString() ?? null,
});

export const createWorkOrderService = (repository: WorkOrderRepository) => {
  /**
   * Technicians see only orders assigned to them, customer users only their own customer's.
   * A customer user without a linked customer sees nothing: the scope matches no row.
   */
  const scopeFor = (actor: Actor): WorkOrderScope | null => {
    const { organizationId } = actor;
    switch (actor.role) {
      case "technician":
        return { organizationId, assigneeId: actor.userId };
      case "customer":
        return actor.customerId ? { organizationId, customerId: actor.customerId } : null;
      default:
        return { organizationId };
    }
  };

  /** The order if the actor may see it, at the version they read. */
  const load = async (actor: Actor, id: string, version: number) => {
    const scope = scopeFor(actor);
    const row = scope ? await repository.findById(scope, id) : null;
    if (!row) throw notFound("Work order");
    if (row.version !== version) throw versionConflict();
    return row;
  };

  /** The order if the actor may see it, at any version. */
  const find = async (actor: Actor, id: string) => {
    assertCan(actor.role, { workOrder: ["read"] });
    const scope = scopeFor(actor);
    const row = scope ? await repository.findById(scope, id) : null;
    if (!row) throw notFound("Work order");
    return row;
  };

  return {
    async get(actor: Actor, id: string): Promise<WorkOrder> {
      return toWorkOrder(await find(actor, id));
    },

    async events(actor: Actor, id: string): Promise<{ items: WorkOrderEvent[] }> {
      await find(actor, id);
      const events = await repository.listEvents(actor.organizationId, id);
      return {
        items: events.map((event) => ({
          id: event.id,
          type: event.type,
          actor: event.actor,
          fromStatus: event.fromStatus,
          toStatus: event.toStatus,
          assignee: event.assignee,
          createdAt: event.createdAt.toISOString(),
        })),
      };
    },

    async assign(actor: Actor, id: string, input: AssignWorkOrderInput): Promise<WorkOrder> {
      assertCan(actor.role, { workOrder: ["assign"] });
      const row = await load(actor, id, input.version);

      const toStatus =
        row.status === "NEW"
          ? nextStatus("NEW", "assign", { role: actor.role, isAssignee: false })
          : reassignable.has(row.status)
            ? row.status
            : null;
      if (!toStatus) throw invalidTransition(`A ${row.status} work order cannot be assigned.`);

      if (!(await repository.isTechnician(actor.organizationId, input.assigneeId))) {
        throw validationFailed([
          { path: "assigneeId", message: "Choose a technician in your organization" },
        ]);
      }

      const updated = await repository.update(
        actor.organizationId,
        id,
        input.version,
        { status: toStatus, assigneeId: input.assigneeId },
        {
          actorId: actor.userId,
          type: "ASSIGNED",
          fromStatus: row.status,
          toStatus,
          assigneeId: input.assigneeId,
        },
      );
      if (!updated) throw versionConflict();
      return toWorkOrder(updated);
    },

    async transition(
      actor: Actor,
      id: string,
      input: TransitionWorkOrderInput,
    ): Promise<WorkOrder> {
      assertCan(actor.role, { workOrder: ["transition"] });
      const row = await load(actor, id, input.version);

      const toStatus = nextStatus(row.status, input.action, {
        role: actor.role,
        isAssignee: row.assigneeId === actor.userId,
      });
      if (!toStatus) {
        throw invalidTransition(`"${input.action}" is not allowed on a ${row.status} work order.`);
      }
      if (toStatus === "COMPLETED") {
        // shortcut: checked before the update, not in its transaction; an item unticked in between can slip through, move into the transaction if that matters
        const open = await repository.countOpenChecklistItems(actor.organizationId, id);
        if (open > 0) {
          throw invalidTransition(
            `Finish the checklist first: ${open} ${open === 1 ? "item is" : "items are"} not done.`,
          );
        }
      }

      const updated = await repository.update(
        actor.organizationId,
        id,
        input.version,
        { status: toStatus, ...(toStatus === "COMPLETED" ? { completedAt: new Date() } : {}) },
        { actorId: actor.userId, type: "STATUS_CHANGED", fromStatus: row.status, toStatus },
      );
      if (!updated) throw versionConflict();
      return toWorkOrder(updated);
    },

    async list(actor: Actor, query: WorkOrderListQuery): Promise<Paginated<WorkOrderSummary>> {
      assertCan(actor.role, { workOrder: ["read"] });
      const { page, pageSize } = query;
      const scope = scopeFor(actor);
      const { items, total } = scope
        ? await repository.list(scope, {
            status: query.status,
            assigneeId: query.assigneeId === "me" ? actor.userId : query.assigneeId,
            customerId: query.customerId,
            q: query.q,
            sort: query.sort,
            skip: (page - 1) * pageSize,
            take: pageSize,
          })
        : { items: [], total: 0 };
      return { items: items.map(toSummary), page, pageSize, total };
    },

    async create(actor: Actor, input: CreateInput): Promise<WorkOrder> {
      assertCan(actor.role, { workOrder: ["create"] });
      // Customer users send service requests through POST /portal/orders instead (FO-047).
      if (actor.role === "customer") throw forbidden();

      const { customerId, machineId, title, description, priority, scheduledFor } = input;

      // Another organization's customer gets the same answer as one that does not exist.
      const customer = await repository.findCustomer(actor.organizationId, customerId);
      if (!customer) {
        throw validationFailed([{ path: "customerId", message: "Customer not found" }]);
      }
      if (customer.archivedAt) {
        throw validationFailed([{ path: "customerId", message: "Customer is archived" }]);
      }

      // Same for machines: another organization's machine is "not found", and it must belong
      // to the order's customer.
      if (machineId) {
        const machine = await repository.findMachine(actor.organizationId, machineId);
        if (!machine) {
          throw validationFailed([{ path: "machineId", message: "Machine not found" }]);
        }
        if (machine.customerId !== customerId) {
          throw validationFailed([
            { path: "machineId", message: "Machine does not belong to this customer" },
          ]);
        }
        if (machine.archivedAt) {
          throw validationFailed([{ path: "machineId", message: "Machine is archived" }]);
        }
      }

      const row = await repository.create(actor.organizationId, {
        customerId,
        machineId: machineId ?? null,
        createdById: actor.userId,
        title,
        description,
        priority,
        scheduledFor: scheduledFor ? new Date(scheduledFor) : null,
      });
      return toWorkOrder(row);
    },
  };
};

export const workOrderService = createWorkOrderService(workOrderRepository);
