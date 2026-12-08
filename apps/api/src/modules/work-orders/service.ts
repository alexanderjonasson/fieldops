import type {
  createWorkOrderInputSchema,
  Paginated,
  WorkOrder,
  WorkOrderListQuery,
  WorkOrderSummary,
} from "@fieldops/shared";
import type { z } from "zod";
import { forbidden, validationFailed } from "../../lib/errors";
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
  // shortcut: always null until machines exist (FO-034)
  machine: null,
  assignee: row.assignee,
  scheduledFor: row.scheduledFor?.toISOString() ?? null,
  createdAt: row.createdAt.toISOString(),
});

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

  return {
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
      // shortcut: customer users create service requests in FO-047, with their own rules
      if (actor.role === "customer") throw forbidden();

      const { customerId, machineId, title, description, priority, scheduledFor } = input;
      // shortcut: no machines table until FO-034
      if (machineId) {
        throw validationFailed([{ path: "machineId", message: "Machines are not available yet" }]);
      }

      // Another organization's customer gets the same answer as one that does not exist.
      const customer = await repository.findCustomer(actor.organizationId, customerId);
      if (!customer) {
        throw validationFailed([{ path: "customerId", message: "Customer not found" }]);
      }
      if (customer.archivedAt) {
        throw validationFailed([{ path: "customerId", message: "Customer is archived" }]);
      }

      const row = await repository.create(actor.organizationId, {
        customerId,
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
