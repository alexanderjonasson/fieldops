import type {
  Paginated,
  PortalMachine,
  PortalMachineListQuery,
  PortalOrder,
  PortalOrderListQuery,
  PortalOrderSummary,
} from "@fieldops/shared";
import { toPortalStatus } from "@fieldops/shared";
import { forbidden, notFound } from "../../lib/errors";
import type { Actor } from "../../middleware/authenticate";
import { formatNumber } from "../work-orders/service";
import {
  portalRepository,
  type PortalMachineRow,
  type PortalOrderRow,
  type PortalRepository,
  type PortalScope,
} from "./repository";

export const toPortalMachine = (row: PortalMachineRow): PortalMachine => ({
  id: row.id,
  name: row.name,
  model: row.model,
  lastServiceAt: row.workOrders[0]?.completedAt?.toISOString() ?? null,
  openOrderCount: row._count.workOrders,
});

export const toPortalOrderSummary = (row: PortalOrderRow): PortalOrderSummary => ({
  id: row.id,
  number: formatNumber(row.number),
  title: row.title,
  machine: row.machine,
  status: toPortalStatus(row.status),
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

export const toPortalOrder = (row: PortalOrderRow): PortalOrder => ({
  ...toPortalOrderSummary(row),
  description: row.description,
  completedAt: row.completedAt?.toISOString() ?? null,
});

const empty = <T>(page: number, pageSize: number): Paginated<T> => ({
  items: [],
  page,
  pageSize,
  total: 0,
});

export const createPortalService = (repository: PortalRepository) => {
  /**
   * The portal is for customer users only (403 for staff, who have the internal pages). A
   * customer user without a linked customer gets null: empty lists and 404.
   */
  const scopeFor = (actor: Actor): PortalScope | null => {
    if (actor.role !== "customer") throw forbidden("The portal is for customer users.");
    return actor.customerId
      ? { organizationId: actor.organizationId, customerId: actor.customerId }
      : null;
  };

  return {
    async machines(
      actor: Actor,
      { page, pageSize }: PortalMachineListQuery,
    ): Promise<Paginated<PortalMachine>> {
      const scope = scopeFor(actor);
      if (!scope) return empty(page, pageSize);
      const { items, total } = await repository.listMachines(scope, {
        skip: (page - 1) * pageSize,
        take: pageSize,
      });
      return { items: items.map(toPortalMachine), page, pageSize, total };
    },

    async orders(
      actor: Actor,
      { page, pageSize }: PortalOrderListQuery,
    ): Promise<Paginated<PortalOrderSummary>> {
      const scope = scopeFor(actor);
      if (!scope) return empty(page, pageSize);
      const { items, total } = await repository.listOrders(scope, {
        skip: (page - 1) * pageSize,
        take: pageSize,
      });
      return { items: items.map(toPortalOrderSummary), page, pageSize, total };
    },

    /** Another customer's order, or another organization's, is 404 (ADR-008). */
    async order(actor: Actor, id: string): Promise<PortalOrder> {
      const scope = scopeFor(actor);
      const row = scope ? await repository.findOrder(scope, id) : null;
      if (!row) throw notFound("Work order");
      return toPortalOrder(row);
    },
  };
};

export const portalService = createPortalService(portalRepository);
