import { z } from "zod";
import { idSchema, isoDateTimeSchema, paginated, paginationQuerySchema } from "./common";
import type { WorkOrderStatus } from "./work-orders";

// Customer portal (docs/design/portal.svg), role "customer" only. Every endpoint is scoped to
// the user's own customer, and anything else is 404 (ADR-008). The shapes leave out internal
// notes, time entries, checklists and technician names on purpose (FO-045).

/** Statuses worded for customers. INVOICED is still "completed" to them. */
export const portalStatusSchema = z.enum([
  "RECEIVED",
  "SCHEDULED",
  "IN_PROGRESS",
  "WAITING_FOR_PARTS",
  "COMPLETED",
  "CANCELLED",
]);
export type PortalStatus = z.infer<typeof portalStatusSchema>;

const portalStatusByStatus: Record<WorkOrderStatus, PortalStatus> = {
  NEW: "RECEIVED",
  ASSIGNED: "SCHEDULED",
  IN_PROGRESS: "IN_PROGRESS",
  WAITING_FOR_PARTS: "WAITING_FOR_PARTS",
  COMPLETED: "COMPLETED",
  INVOICED: "COMPLETED",
  CANCELLED: "CANCELLED",
};

export const toPortalStatus = (status: WorkOrderStatus): PortalStatus =>
  portalStatusByStatus[status];

/** GET /portal/machines: one machine card. Archived machines are left out. */
export const portalMachineSchema = z.object({
  id: idSchema,
  name: z.string(),
  model: z.string().nullable(),
  /** When the latest completed work order on this machine was completed. */
  lastServiceAt: isoDateTimeSchema.nullable(),
  /** Orders on this machine that are not completed or cancelled. */
  openOrderCount: z.number().int().min(0),
});
export type PortalMachine = z.infer<typeof portalMachineSchema>;

export const paginatedPortalMachinesSchema = paginated(portalMachineSchema);

/** GET /portal/machines, sorted by name. */
export const portalMachineListQuerySchema = paginationQuerySchema;
export type PortalMachineListQuery = z.infer<typeof portalMachineListQuerySchema>;

/** GET /portal/orders: one row in "My orders". */
export const portalOrderSummarySchema = z.object({
  id: idSchema,
  /** "WO-1004", the number the customer can quote on the phone. */
  number: z.string(),
  title: z.string(),
  machine: z.object({ id: idSchema, name: z.string() }).nullable(),
  status: portalStatusSchema,
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});
export type PortalOrderSummary = z.infer<typeof portalOrderSummarySchema>;

export const paginatedPortalOrdersSchema = paginated(portalOrderSummarySchema);

/** GET /portal/orders, most recently updated first. */
export const portalOrderListQuerySchema = paginationQuerySchema;
export type PortalOrderListQuery = z.infer<typeof portalOrderListQuerySchema>;

/** GET /portal/orders/:id, and the 201 body of POST /portal/orders. */
export const portalOrderSchema = portalOrderSummarySchema.extend({
  /** The description as written when the order was created. */
  description: z.string(),
  completedAt: isoDateTimeSchema.nullable(),
});
export type PortalOrder = z.infer<typeof portalOrderSchema>;

/**
 * POST /portal/orders: a service request. Creates a work order NEW with source CUSTOMER for the
 * user's own customer (FO-047). A machine of another customer, or an archived one, is a field
 * error on machineId.
 */
export const createServiceRequestInputSchema = z.object({
  machineId: idSchema,
  title: z.string().trim().min(1, "Tell us what is wrong").max(200),
  description: z.string().trim().max(5000).default(""),
});
export type CreateServiceRequestInput = z.input<typeof createServiceRequestInputSchema>;
