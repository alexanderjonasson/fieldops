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
  /** Set only for role "customer": the customer they belong to (CustomerAccess, FO-036). */
  customer: z.object({ id: idSchema, name: z.string() }).nullable(),
});
export type Member = z.infer<typeof memberSchema>;

/**
 * GET /members: owners and admins (members page) and dispatchers (assign dialog).
 * Filter by role, e.g. technicians for the assign dialog.
 */
export const memberListQuerySchema = paginationQuerySchema.extend({
  role: roleSchema.optional(),
});
export type MemberListQuery = z.infer<typeof memberListQuerySchema>;

export const paginatedMembersSchema = paginated(memberSchema);

/** The roles a member can be changed to. A customer user stays a customer: remove and invite again. */
export const staffRoleSchema = roleSchema.exclude(["customer"]);
export type StaffRole = z.infer<typeof staffRoleSchema>;

/**
 * PATCH /members/:id: change a member's role (FO-057). Answers the updated Member.
 * - Owners and admins only, and only owners can make someone an owner or change an owner.
 * - A customer user's role cannot change: a field error on role.
 * - The last owner cannot stop being an owner: 409 LAST_OWNER.
 *
 * DELETE /members/:id removes a member (204), with the same owner rules. Nobody removes
 * themselves. The person is signed out and keeps their account, so they can accept an
 * invitation again (ADR-012).
 */
export const updateMemberInputSchema = z.object({
  role: staffRoleSchema,
});
export type UpdateMemberInput = z.infer<typeof updateMemberInputSchema>;
