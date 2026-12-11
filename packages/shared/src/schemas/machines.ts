import { z } from "zod";
import {
  idSchema,
  isoDateTimeSchema,
  latestPastDate,
  paginated,
  paginationQuerySchema,
} from "./common";
import { workOrderStatusSchema } from "./work-orders";

const ref = z.object({ id: idSchema, name: z.string() });

/** A machine at a customer site. Fields from docs/design/machine-detail.svg. */
export const machineSchema = z.object({
  id: idSchema,
  customer: ref,
  name: z.string(),
  model: z.string().nullable(),
  /** Unique per organization when set. */
  serialNumber: z.string().nullable(),
  location: z.string().nullable(),
  /** Plain date, no time zone: "2022-03-15". */
  installedOn: z.iso.date().nullable(),
  notes: z.string().nullable(),
  /** Engine hours on the meter, as last read. */
  hourMeter: z.number().int().nullable(),
  /** The meter reading at which the next service is due, e.g. 2500. */
  nextServiceHours: z.number().int().nullable(),
  /** When the latest COMPLETED or INVOICED work order on this machine was completed. */
  lastServiceAt: isoDateTimeSchema.nullable(),
  archivedAt: isoDateTimeSchema.nullable(),
  createdAt: isoDateTimeSchema,
});
export type Machine = z.infer<typeof machineSchema>;

export const paginatedMachinesSchema = paginated(machineSchema);

/** GET /machines/:id: the machine plus the counters on its detail page. */
export const machineDetailSchema = machineSchema.extend({
  /** Work orders on this machine that are not COMPLETED, INVOICED or CANCELLED. */
  openOrderCount: z.number().int().min(0),
});
export type MachineDetail = z.infer<typeof machineDetailSchema>;

// Optional fields accept "" so the edit form can clear them: the API stores an empty value as null.
const optionalText = (max: number) => z.string().trim().max(max).optional();

const dateFormat = z.iso.date();
const isDate = (value: string) => dateFormat.safeParse(value).success;
const optionalDate = z
  .string()
  .trim()
  .refine((value) => value === "" || isDate(value), "Enter a valid date")
  .refine(
    (value) => !isDate(value) || value <= latestPastDate(),
    "Install date cannot be in the future",
  )
  .optional();

const maxHours = 1_000_000;
/** Whole hours as typed in the form; "" clears the field. */
const optionalHours = z
  .string()
  .trim()
  .refine((value) => value === "" || /^\d+$/.test(value), "Enter whole hours, e.g. 2500")
  .refine((value) => value === "" || Number(value) <= maxHours, "Must be at most 1 000 000 h")
  .optional();

export const createMachineInputSchema = z.object({
  customerId: idSchema,
  name: z.string().trim().min(1, "Name is required").max(200),
  model: optionalText(100),
  serialNumber: optionalText(100),
  location: optionalText(200),
  installedOn: optionalDate,
  notes: optionalText(2000),
  hourMeter: optionalHours,
  nextServiceHours: optionalHours,
});
export type CreateMachineInput = z.infer<typeof createMachineInputSchema>;

/** PATCH /machines/:id. Only sent fields change; customerId moves the machine to another customer. */
export const updateMachineInputSchema = createMachineInputSchema.partial();
export type UpdateMachineInput = z.infer<typeof updateMachineInputSchema>;

export const machineListQuerySchema = paginationQuerySchema.extend({
  /** Name, model or serial number. */
  q: z.string().trim().min(1).optional(),
  customerId: idSchema.optional(),
  // stringbool: "false" must parse as false, which z.coerce.boolean gets wrong
  includeArchived: z.stringbool().default(false),
});
export type MachineListQuery = z.infer<typeof machineListQuerySchema>;

/** One work order in a machine's service history (docs/design/machine-detail.svg). */
export const machineHistoryItemSchema = z.object({
  id: idSchema,
  number: z.string(),
  title: z.string(),
  status: workOrderStatusSchema,
  assignee: ref.nullable(),
  createdAt: isoDateTimeSchema,
  completedAt: isoDateTimeSchema.nullable(),
  /** Sum of the order's time entries. */
  totalMinutes: z.number().int().min(0),
  checklist: z.object({
    done: z.number().int().min(0),
    total: z.number().int().min(0),
  }),
});
export type MachineHistoryItem = z.infer<typeof machineHistoryItemSchema>;

/** GET /machines/:id/history?page=…, newest first. The UI pages with "Show older". */
export const machineHistoryQuerySchema = paginationQuerySchema;
export type MachineHistoryQuery = z.infer<typeof machineHistoryQuerySchema>;

export const paginatedMachineHistorySchema = paginated(machineHistoryItemSchema);
