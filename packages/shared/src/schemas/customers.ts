import { z } from "zod";
import { idSchema, isoDateTimeSchema, paginated, paginationQuerySchema } from "./common";

export const customerSchema = z.object({
  id: idSchema,
  name: z.string(),
  orgNumber: z.string().nullable(),
  address: z.string().nullable(),
  contactEmail: z.email().nullable(),
  phone: z.string().nullable(),
  archivedAt: isoDateTimeSchema.nullable(),
  createdAt: isoDateTimeSchema,
});
export type Customer = z.infer<typeof customerSchema>;

export const paginatedCustomersSchema = paginated(customerSchema);

// Optional text fields accept "" so a form can clear them: the API stores an empty value as null.
const optionalText = (max: number) => z.string().trim().max(max).optional();

const emailFormat = z.email();
const optionalEmail = z
  .string()
  .trim()
  .max(254)
  .refine((value) => value === "" || emailFormat.safeParse(value).success, "Invalid email address")
  .optional();

export const createCustomerInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  orgNumber: optionalText(20),
  address: optionalText(300),
  contactEmail: optionalEmail,
  phone: optionalText(30),
});
export type CreateCustomerInput = z.infer<typeof createCustomerInputSchema>;

export const updateCustomerInputSchema = createCustomerInputSchema.partial();
export type UpdateCustomerInput = z.infer<typeof updateCustomerInputSchema>;

export const customerListQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().min(1).optional(),
  // stringbool: "false" must parse as false, which z.coerce.boolean gets wrong
  includeArchived: z.stringbool().default(false),
});
export type CustomerListQuery = z.infer<typeof customerListQuerySchema>;
