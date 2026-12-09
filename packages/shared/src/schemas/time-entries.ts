import { z } from "zod";
import { idSchema, isoDateTimeSchema, latestPastDate } from "./common";

/** One working day is the most a single entry can hold. */
const MAX_MINUTES = 24 * 60;

/**
 * Time a technician logged on a work order. Internal only: customer users never receive time
 * entries, from any endpoint (FO-042, FO-045).
 */
export const timeEntrySchema = z.object({
  id: idSchema,
  minutes: z.number().int().min(1),
  /** The day the work was done, e.g. "2026-12-08". */
  workedOn: z.iso.date(),
  note: z.string(),
  user: z.object({ id: idSchema, name: z.string() }),
  createdAt: isoDateTimeSchema,
});
export type TimeEntry = z.infer<typeof timeEntrySchema>;

/** GET /work-orders/:id/time-entries, newest first, with the sum for the header. */
export const timeEntriesSchema = z.object({
  items: z.array(timeEntrySchema),
  totalMinutes: z.number().int().min(0),
});
export type TimeEntries = z.infer<typeof timeEntriesSchema>;

/**
 * POST /work-orders/:id/time-entries, logged as the signed-in user. DELETE
 * /work-orders/:id/time-entries/:entryId removes one of your own entries.
 */
export const createTimeEntryInputSchema = z.object({
  minutes: z
    .number()
    .int("Whole minutes only")
    .min(1, "Must be more than 0 minutes")
    .max(MAX_MINUTES, "At most 24 hours in one entry"),
  /** Defaults to today on the server. Work cannot be logged on a day that has not come yet. */
  workedOn: z.iso
    .date()
    .refine((value) => value <= latestPastDate(), "Work day cannot be in the future")
    .optional(),
  note: z.string().trim().max(500).default(""),
});
export type CreateTimeEntryInput = z.input<typeof createTimeEntryInputSchema>;
