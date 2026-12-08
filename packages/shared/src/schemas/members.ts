import { z } from "zod";
import { idSchema, paginated, paginationQuerySchema } from "./common";
import { roleSchema } from "./me";

/** One person in the organization. */
export const memberSchema = z.object({
  /** The membership id. */
  id: idSchema,
  /** The user id: what work orders store as assigneeId. */
  userId: idSchema,
  name: z.string(),
  email: z.email(),
  role: roleSchema,
});
export type Member = z.infer<typeof memberSchema>;

/** GET /members. Filter by role, e.g. technicians for the assign dialog. */
export const memberListQuerySchema = paginationQuerySchema.extend({
  role: roleSchema.optional(),
});
export type MemberListQuery = z.infer<typeof memberListQuerySchema>;

export const paginatedMembersSchema = paginated(memberSchema);
