import {
  roleSchema,
  type CreateInvitationInput,
  type Invitation,
  type InvitationListQuery,
  type InvitationPreview,
  type InvitationStatus,
  type Paginated,
} from "@fieldops/shared";
import { DomainError, forbidden, notFound, validationFailed } from "../../lib/errors";
import type { Actor } from "../../middleware/authenticate";
import { assertCan } from "../auth/permissions";
import { invitationRepository, type InvitationRepository, type InvitationRow } from "./repository";

/** An account belongs to one organization (ADR-012). */
const oneOrganizationMessage =
  "Already belongs to another organization. An account can belong to one organization.";

/** How long a link works (docs/design/members.svg: created Dec 7, expires Dec 14). */
export const invitationLifetimeMs = 7 * 24 * 60 * 60 * 1000;

const toInvitation = (row: InvitationRow): Invitation => ({
  id: row.id,
  email: row.email,
  role: roleSchema.parse(row.role),
  customer: row.customer?.customer ?? null,
  // Better Auth's column is nullable; ours always set it.
  expiresAt: (row.expiresAt ?? row.createdAt).toISOString(),
  createdAt: row.createdAt.toISOString(),
});

const statusOf = (row: { status: string; expiresAt: Date | null }, now: Date): InvitationStatus => {
  if (row.status === "accepted" || row.status === "canceled") return row.status;
  return row.expiresAt && row.expiresAt > now ? "pending" : "expired";
};

const unavailableDetail: Record<Exclude<InvitationStatus, "pending">, string> = {
  expired: "This invitation has expired.",
  accepted: "This invitation has already been used.",
  canceled: "This invitation was revoked.",
};

const unavailable = (status: Exclude<InvitationStatus, "pending">) =>
  new DomainError("INVITATION_UNAVAILABLE", "This invitation can no longer be used", {
    detail: unavailableDetail[status],
  });

export const createInvitationService = (
  repository: InvitationRepository,
  clock: () => Date = () => new Date(),
) => {
  /** The invitation if it can still be accepted; otherwise 404 or 410. */
  const findUsable = async (id: string) => {
    const row = await repository.findForAccept(id);
    if (!row) throw notFound("Invitation");
    const status = statusOf(row, clock());
    if (status !== "pending") throw unavailable(status);
    return row;
  };

  return {
    async list(actor: Actor, query: InvitationListQuery): Promise<Paginated<Invitation>> {
      assertCan(actor.role, { invitation: ["create"] });
      const { page, pageSize } = query;
      const { items, total } = await repository.listPending(actor.organizationId, {
        skip: (page - 1) * pageSize,
        take: pageSize,
      });
      return { items: items.map(toInvitation), page, pageSize, total };
    },

    async create(actor: Actor, input: CreateInvitationInput): Promise<Invitation> {
      assertCan(actor.role, { invitation: ["create"] });
      const errors: { path: string; message: string }[] = [];
      if (input.role === "owner" && actor.role !== "owner") {
        errors.push({ path: "role", message: "Only owners can invite owners" });
      }
      const now = clock();
      const organizationId = await repository.findOrganizationOf(input.email);
      if (organizationId === actor.organizationId) {
        errors.push({ path: "email", message: "Already a member of this organization" });
      } else if (organizationId) {
        // Says no more than that: the other organization's name is not ours to show.
        errors.push({ path: "email", message: oneOrganizationMessage });
      } else if (await repository.hasPending(actor.organizationId, input.email, now)) {
        errors.push({
          path: "email",
          message: "Already invited. Revoke that invitation to create a new one.",
        });
      }
      if (input.customerId) {
        // Another organization's customer gets the same answer as one that does not exist.
        const customer = await repository.findCustomer(actor.organizationId, input.customerId);
        if (!customer) errors.push({ path: "customerId", message: "Customer not found" });
        else if (customer.archivedAt) {
          errors.push({ path: "customerId", message: "Customer is archived" });
        }
      }
      if (errors.length > 0) throw validationFailed(errors);

      const row = await repository.create(actor.organizationId, {
        email: input.email,
        role: input.role,
        customerId: input.customerId,
        inviterId: actor.userId,
        createdAt: now,
        expiresAt: new Date(now.getTime() + invitationLifetimeMs),
      });
      return toInvitation(row);
    },

    async revoke(actor: Actor, id: string): Promise<void> {
      assertCan(actor.role, { invitation: ["cancel"] });
      if (!(await repository.revoke(actor.organizationId, id))) throw notFound("Invitation");
    },

    /** Public: the link is the secret. Shows used and expired invitations too, with a status. */
    async preview(id: string): Promise<InvitationPreview> {
      const row = await repository.findForAccept(id);
      if (!row) throw notFound("Invitation");
      return {
        id: row.id,
        organizationName: row.organization.name,
        email: row.email,
        role: roleSchema.parse(row.role),
        customerName: row.customer?.customer.name ?? null,
        status: statusOf(row, clock()),
      };
    },

    /** Throws 404, 410 or 403 before anything is created; see accept for the rest. */
    findUsable,

    /**
     * Joins the organization as the signed-in user. Returns the organization id, so the caller
     * can answer with the new MeResponse.
     */
    async accept(
      user: { userId: string; email: string; sessionId: string | null },
      id: string,
    ): Promise<string> {
      const row = await findUsable(id);
      if (user.email.toLowerCase() !== row.email.toLowerCase()) {
        throw forbidden(
          `This invitation is for ${row.email}. Sign in with that email to accept it.`,
        );
      }
      if (await repository.hasOrganization(user.userId)) {
        throw forbidden("You already belong to an organization. An account can belong to one.");
      }
      const accepted = await repository.accept({
        invitationId: row.id,
        organizationId: row.organizationId,
        userId: user.userId,
        role: row.role,
        customerId: row.customer?.customer.id ?? null,
        sessionId: user.sessionId,
        now: clock(),
      });
      if (!accepted) {
        // Accepted, revoked or expired between the check and the transaction.
        const latest = await repository.findForAccept(id);
        const status = latest ? statusOf(latest, clock()) : "canceled";
        throw unavailable(status === "pending" ? "accepted" : status);
      }
      return row.organizationId;
    },
  };
};

export const invitationService = createInvitationService(invitationRepository);
