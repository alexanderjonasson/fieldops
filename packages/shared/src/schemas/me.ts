import { z } from "zod";
import { idSchema } from "./common";

export const roleSchema = z.enum(["owner", "admin", "dispatcher", "technician", "customer"]);
export type Role = z.infer<typeof roleSchema>;

export const meResponseSchema = z.object({
  user: z.object({ id: idSchema, name: z.string(), email: z.email() }),
  organization: z.object({
    id: idSchema,
    name: z.string(),
    slug: z.string(),
    /** A demo organization from POST /demo: the web app shows the role switcher. */
    isDemo: z.boolean(),
  }),
  role: roleSchema,
  /** Set only for role "customer": the customer this portal user belongs to. */
  customerId: idSchema.nullable(),
});
export type MeResponse = z.infer<typeof meResponseSchema>;
