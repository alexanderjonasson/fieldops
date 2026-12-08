import type {
  createTimeEntryInputSchema,
  TimeEntries,
  TimeEntry,
  WorkOrderStatus,
} from "@fieldops/shared";
import type { z } from "zod";
import { forbidden, invalidTransition, notFound } from "../../lib/errors";
import type { Actor } from "../../middleware/authenticate";
import { assertCan } from "../auth/permissions";
import { workOrderService } from "../work-orders/service";
import { timeEntryRepository, type TimeEntryRow } from "./repository";

/** The parsed body, with the note defaulted to "". */
type CreateInput = z.output<typeof createTimeEntryInputSchema>;

// Time on an invoiced or cancelled order would never be billed, so it is refused.
const locked = new Set<WorkOrderStatus>(["INVOICED", "CANCELLED"]);

const toEntry = (row: TimeEntryRow): TimeEntry => ({
  id: row.id,
  minutes: row.minutes,
  workedOn: row.workedOn.toISOString().slice(0, 10),
  note: row.note,
  user: row.user,
  createdAt: row.createdAt.toISOString(),
});

/**
 * Time entries are internal: customer users get 403 even for their own orders (FO-042, FO-045).
 * Everyone else must be able to see the order (404 otherwise).
 */
const visibleOrder = async (actor: Actor, workOrderId: string) => {
  if (actor.role === "customer") throw forbidden();
  return workOrderService.get(actor, workOrderId);
};

const openOrder = async (actor: Actor, workOrderId: string) => {
  const order = await visibleOrder(actor, workOrderId);
  if (locked.has(order.status)) {
    throw invalidTransition(`Time cannot be logged on a ${order.status} work order.`);
  }
  return order;
};

export const timeEntryService = {
  async list(actor: Actor, workOrderId: string): Promise<TimeEntries> {
    await visibleOrder(actor, workOrderId);
    const rows = await timeEntryRepository.list(actor.organizationId, workOrderId);
    return {
      items: rows.map(toEntry),
      totalMinutes: rows.reduce((sum, row) => sum + row.minutes, 0),
    };
  },

  /** Logged as the signed-in user: office roles, or the technician assigned to the order. */
  async create(actor: Actor, workOrderId: string, input: CreateInput): Promise<TimeEntry> {
    assertCan(actor.role, { workOrder: ["transition"] });
    await openOrder(actor, workOrderId);
    // workedOn defaults to today's date in UTC: the API has no time zone of the user.
    const workedOn = input.workedOn ?? new Date().toISOString().slice(0, 10);
    const row = await timeEntryRepository.create(actor.organizationId, workOrderId, {
      userId: actor.userId,
      minutes: input.minutes,
      workedOn: new Date(workedOn),
      note: input.note,
    });
    return toEntry(row);
  },

  /** Only your own entries: nobody removes time someone else logged. */
  async remove(actor: Actor, workOrderId: string, entryId: string): Promise<void> {
    await openOrder(actor, workOrderId);
    const entry = await timeEntryRepository.find(actor.organizationId, workOrderId, entryId);
    if (!entry) throw notFound("Time entry");
    if (entry.userId !== actor.userId) throw forbidden();
    await timeEntryRepository.delete(entry.id);
  },
};
