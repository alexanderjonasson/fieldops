import type {
  Checklist,
  ChecklistItem,
  CreateChecklistItemInput,
  UpdateChecklistItemInput,
  WorkOrderStatus,
} from "@fieldops/shared";
import { invalidTransition, notFound } from "../../lib/errors";
import type { Actor } from "../../middleware/authenticate";
import { assertCan } from "../auth/permissions";
import { workOrderService } from "../work-orders/service";
import { checklistRepository, type ChecklistRow } from "./repository";

// A finished or cancelled order keeps the checklist it was closed with.
const closed = new Set<WorkOrderStatus>(["COMPLETED", "INVOICED", "CANCELLED"]);

const toItem = (row: ChecklistRow): ChecklistItem => ({
  id: row.id,
  label: row.label,
  done: row.doneAt !== null,
  doneBy: row.doneBy,
  doneAt: row.doneAt?.toISOString() ?? null,
});

/** The order if the actor may see it (404 otherwise), and refuses changes once it is closed. */
const openOrder = async (actor: Actor, workOrderId: string) => {
  const order = await workOrderService.get(actor, workOrderId);
  if (closed.has(order.status)) {
    throw invalidTransition(`The checklist of a ${order.status} work order cannot change.`);
  }
  return order;
};

const findItem = async (actor: Actor, workOrderId: string, itemId: string) => {
  const item = await checklistRepository.find(actor.organizationId, workOrderId, itemId);
  if (!item) throw notFound("Checklist item");
  return item;
};

export const checklistService = {
  async list(actor: Actor, workOrderId: string): Promise<Checklist> {
    await workOrderService.get(actor, workOrderId);
    const rows = await checklistRepository.list(actor.organizationId, workOrderId);
    return { items: rows.map(toItem) };
  },

  /** Office roles plan the checklist. */
  async create(
    actor: Actor,
    workOrderId: string,
    input: CreateChecklistItemInput,
  ): Promise<ChecklistItem> {
    assertCan(actor.role, { workOrder: ["update"] });
    await openOrder(actor, workOrderId);
    return toItem(await checklistRepository.create(actor.organizationId, workOrderId, input.label));
  },

  /**
   * Ticking needs the transition permission, so the assigned technician can do it (their scope
   * only finds their own orders). Changing the label is for office roles, like creating.
   */
  async update(
    actor: Actor,
    workOrderId: string,
    itemId: string,
    input: UpdateChecklistItemInput,
  ): Promise<ChecklistItem> {
    assertCan(actor.role, { workOrder: input.label === undefined ? ["transition"] : ["update"] });
    await openOrder(actor, workOrderId);
    const item = await findItem(actor, workOrderId, itemId);

    // done is set, not toggled: ticking a done item again keeps who did it first.
    const tick =
      input.done === undefined || input.done === (item.doneAt !== null)
        ? {}
        : input.done
          ? { doneAt: new Date(), doneById: actor.userId }
          : { doneAt: null, doneById: null };
    return toItem(await checklistRepository.update(item.id, { label: input.label, ...tick }));
  },

  async remove(actor: Actor, workOrderId: string, itemId: string): Promise<void> {
    assertCan(actor.role, { workOrder: ["update"] });
    await openOrder(actor, workOrderId);
    const item = await findItem(actor, workOrderId, itemId);
    await checklistRepository.delete(item.id);
  },
};
