import { z } from "zod";
import { idSchema, isoDateTimeSchema } from "./common";

const labelSchema = z.string().trim().min(1, "Write what needs to be done").max(200);

/**
 * One step on a work order's checklist. Moving an order to COMPLETED is refused with
 * 409 INVALID_TRANSITION while any item is not done (FO-041).
 */
export const checklistItemSchema = z.object({
  id: idSchema,
  label: labelSchema,
  done: z.boolean(),
  /** Who ticked it and when; null while not done. */
  doneBy: z.object({ id: idSchema, name: z.string() }).nullable(),
  doneAt: isoDateTimeSchema.nullable(),
});
export type ChecklistItem = z.infer<typeof checklistItemSchema>;

/** GET /work-orders/:id/checklist, in the order the items were added. */
export const checklistSchema = z.object({ items: z.array(checklistItemSchema) });
export type Checklist = z.infer<typeof checklistSchema>;

/** POST /work-orders/:id/checklist: adds an item at the end. */
export const createChecklistItemInputSchema = z.object({ label: labelSchema });
export type CreateChecklistItemInput = z.infer<typeof createChecklistItemInputSchema>;

/**
 * PATCH /work-orders/:id/checklist/:itemId. `done` is set, not toggled, so sending the same value
 * twice (a double tap, a retry) changes nothing. DELETE on the same path removes an item.
 */
export const updateChecklistItemInputSchema = z
  .object({ label: labelSchema, done: z.boolean() })
  .partial()
  .refine((input) => input.label !== undefined || input.done !== undefined, {
    message: "Send label or done",
  });
export type UpdateChecklistItemInput = z.infer<typeof updateChecklistItemInputSchema>;
