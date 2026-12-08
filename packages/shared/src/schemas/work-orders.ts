import { z } from "zod";
import { idSchema, isoDateTimeSchema, paginated, paginationQuerySchema } from "./common";

export const workOrderStatusSchema = z.enum([
  "NEW",
  "ASSIGNED",
  "IN_PROGRESS",
  "WAITING_FOR_PARTS",
  "COMPLETED",
  "INVOICED",
  "CANCELLED",
]);
export type WorkOrderStatus = z.infer<typeof workOrderStatusSchema>;

export const workOrderPrioritySchema = z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]);
export type WorkOrderPriority = z.infer<typeof workOrderPrioritySchema>;

export const workOrderSourceSchema = z.enum(["INTERNAL", "CUSTOMER"]);
export type WorkOrderSource = z.infer<typeof workOrderSourceSchema>;

const ref = z.object({ id: idSchema, name: z.string() });

/** One row in the work order list. */
export const workOrderSummarySchema = z.object({
  id: idSchema,
  /** Human-readable number per organization, e.g. "WO-1001". */
  number: z.string(),
  title: z.string(),
  status: workOrderStatusSchema,
  priority: workOrderPrioritySchema,
  customer: ref,
  machine: ref.nullable(),
  assignee: ref.nullable(),
  scheduledFor: isoDateTimeSchema.nullable(),
  createdAt: isoDateTimeSchema,
});
export type WorkOrderSummary = z.infer<typeof workOrderSummarySchema>;

export const paginatedWorkOrdersSchema = paginated(workOrderSummarySchema);

export const workOrderSchema = workOrderSummarySchema.extend({
  description: z.string(),
  source: workOrderSourceSchema,
  /** Optimistic concurrency token (ADR-010): send it back on every update. */
  version: z.number().int().min(0),
  completedAt: isoDateTimeSchema.nullable(),
});
export type WorkOrder = z.infer<typeof workOrderSchema>;

export const createWorkOrderInputSchema = z.object({
  customerId: idSchema,
  machineId: idSchema.optional(),
  title: z.string().trim().min(1, "Title is required").max(200),
  description: z.string().trim().max(5000).default(""),
  priority: workOrderPrioritySchema.default("NORMAL"),
  scheduledFor: isoDateTimeSchema.optional(),
});
export type CreateWorkOrderInput = z.input<typeof createWorkOrderInputSchema>;

export const workOrderSortSchema = z.enum(["createdAt", "-createdAt", "number", "-number"]);

export const workOrderListQuerySchema = paginationQuerySchema.extend({
  status: workOrderStatusSchema.optional(),
  /** A member id, or "me" for the signed-in user. */
  assigneeId: idSchema.optional(),
  customerId: idSchema.optional(),
  q: z.string().trim().min(1).optional(),
  sort: workOrderSortSchema.default("-createdAt"),
});
export type WorkOrderListQuery = z.infer<typeof workOrderListQuerySchema>;

export const workOrderEventTypeSchema = z.enum(["CREATED", "ASSIGNED", "STATUS_CHANGED"]);
export type WorkOrderEventType = z.infer<typeof workOrderEventTypeSchema>;

/** One entry in a work order's timeline. */
export const workOrderEventSchema = z.object({
  id: idSchema,
  type: workOrderEventTypeSchema,
  /** Who did it. */
  actor: ref,
  /** Status before the event; null when the order was created. */
  fromStatus: workOrderStatusSchema.nullable(),
  toStatus: workOrderStatusSchema.nullable(),
  /** ASSIGNED: the technician it was assigned to; null for other types or a deleted user. */
  assignee: ref.nullable(),
  createdAt: isoDateTimeSchema,
});
export type WorkOrderEvent = z.infer<typeof workOrderEventSchema>;

/** GET /work-orders/:id/events, newest first. */
export const workOrderEventsSchema = z.object({ items: z.array(workOrderEventSchema) });
