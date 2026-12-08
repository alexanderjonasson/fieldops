import { z } from "zod";
import { idSchema, isoDateTimeSchema, paginated, paginationQuerySchema } from "./common";
import { roleSchema } from "./me";

// Invitations (FO-036, docs/design/members.svg). No email is sent in v1: an owner or admin
// creates a link, copies it and sends it themselves. The link is /invite/:id in the web app.

const ref = z.object({ id: idSchema, name: z.string() });

/** A pending invitation, as owners and admins see it on the members page. */
export const invitationSchema = z.object({
  /** Also the secret in the link: random and unguessable. */
  id: idSchema,
  email: z.email(),
  role: roleSchema,
  /** Set only for role "customer": accepting links the user to this customer (CustomerAccess). */
  customer: ref.nullable(),
  /** Seven days after it was created. An expired invitation stays listed until revoked. */
  expiresAt: isoDateTimeSchema,
  createdAt: isoDateTimeSchema,
});
export type Invitation = z.infer<typeof invitationSchema>;

/** GET /invitations: pending invitations, newest first. Owners and admins only. */
export const invitationListQuerySchema = paginationQuerySchema;
export type InvitationListQuery = z.infer<typeof invitationListQuerySchema>;
export const paginatedInvitationsSchema = paginated(invitationSchema);

/**
 * POST /invitations: answers 201 with the Invitation. Owners and admins only, and only owners
 * may invite owners. Field errors for an email that is already a member or already has a
 * pending invitation. DELETE /invitations/:id revokes one (204).
 */
export const createInvitationInputSchema = z
  .object({
    email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address")),
    role: roleSchema,
    customerId: idSchema.optional(),
  })
  .superRefine((input, ctx) => {
    if (input.role === "customer" && !input.customerId) {
      ctx.addIssue({
        code: "custom",
        path: ["customerId"],
        message: "Choose the customer this user belongs to",
      });
    }
    if (input.role !== "customer" && input.customerId) {
      ctx.addIssue({
        code: "custom",
        path: ["customerId"],
        message: "Only customer users belong to a customer",
      });
    }
  });
export type CreateInvitationInput = z.infer<typeof createInvitationInputSchema>;

/**
 * Why an invitation can no longer be used. `expired` is computed from expiresAt; the others
 * are stored. Accepting anything but `pending` answers 410 INVITATION_UNAVAILABLE.
 */
export const invitationStatusSchema = z.enum(["pending", "expired", "accepted", "canceled"]);
export type InvitationStatus = z.infer<typeof invitationStatusSchema>;

/**
 * GET /invites/:id, without a session: what the accept page shows before anyone signs in.
 * An unknown id is 404.
 */
export const invitationPreviewSchema = z.object({
  id: idSchema,
  organizationName: z.string(),
  email: z.email(),
  role: roleSchema,
  customerName: z.string().nullable(),
  status: invitationStatusSchema,
});
export type InvitationPreview = z.infer<typeof invitationPreviewSchema>;

// POST /invites/:id/accept: no body, needs a session whose user has the invitation's email
// (otherwise 403). Creates the membership, plus CustomerAccess for role "customer", switches
// the session to the organization and answers MeResponse. Accepting as someone who is
// already a member just switches the session.

/**
 * POST /invites/:id/sign-up: for someone without an account. Creates the user with the
 * invitation's email, accepts the invitation, signs in and answers 201 with MeResponse.
 * Field error on `password` rules; 400 with a field error on `email` when the address
 * already has an account (sign in and accept instead).
 */
export const invitationSignUpInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  password: z.string().min(8, "At least 8 characters").max(128),
});
export type InvitationSignUpInput = z.infer<typeof invitationSignUpInputSchema>;
