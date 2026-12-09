import { randomUUID } from "node:crypto";
import type { Role } from "@fieldops/shared";
import type { Prisma } from "../../generated/prisma/client";
import { prisma } from "../../db/client";
import { escapeLike } from "../../lib/search";

const invitationInclude = {
  customer: { select: { customer: { select: { id: true, name: true } } } },
} satisfies Prisma.InvitationInclude;

export type InvitationRow = Prisma.InvitationGetPayload<{ include: typeof invitationInclude }>;

/** Not accepted or revoked, and not expired. */
const pendingWhere = (now: Date): Prisma.InvitationWhereInput => ({
  status: "pending",
  expiresAt: { gt: now },
});

export type NewInvitation = {
  email: string;
  role: Role;
  customerId: string | undefined;
  inviterId: string;
  createdAt: Date;
  expiresAt: Date;
};

export const invitationRepository = {
  /** Pending invitations, expired ones included, newest first. */
  async listPending(organizationId: string, page: { skip: number; take: number }) {
    const where = { organizationId, status: "pending" };
    const [items, total] = await prisma.$transaction([
      prisma.invitation.findMany({
        where,
        include: invitationInclude,
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        skip: page.skip,
        take: page.take,
      }),
      prisma.invitation.count({ where }),
    ]);
    return { items, total };
  },

  /** The organization an email already belongs to, if any: an account has one (ADR-012). */
  findOrganizationOf(email: string) {
    return prisma.member
      .findFirst({
        // equals + insensitive is ILIKE, so _ and % in the email must be escaped (FO-070).
        where: { user: { email: { equals: escapeLike(email), mode: "insensitive" } } },
        select: { organizationId: true },
      })
      .then((member) => member?.organizationId ?? null);
  },

  hasOrganization(userId: string) {
    return prisma.member.count({ where: { userId } }).then((count) => count > 0);
  },

  hasPending(organizationId: string, email: string, now: Date) {
    return prisma.invitation
      .count({ where: { organizationId, email, ...pendingWhere(now) } })
      .then((count) => count > 0);
  },

  findCustomer(organizationId: string, customerId: string) {
    return prisma.customer.findFirst({
      where: { organizationId, id: customerId },
      select: { archivedAt: true },
    });
  },

  create(organizationId: string, data: NewInvitation): Promise<InvitationRow> {
    return prisma.invitation.create({
      data: {
        // The id is the secret in the link: a random UUID.
        id: randomUUID(),
        organizationId,
        email: data.email,
        role: data.role,
        inviterId: data.inviterId,
        createdAt: data.createdAt,
        expiresAt: data.expiresAt,
        ...(data.customerId ? { customer: { create: { customerId: data.customerId } } } : {}),
      },
      include: invitationInclude,
    });
  },

  /** Revokes a pending invitation. False when it is not in the organization. */
  async revoke(organizationId: string, id: string): Promise<boolean> {
    const invitation = await prisma.invitation.findFirst({
      where: { organizationId, id },
      select: { id: true },
    });
    if (!invitation) return false;
    await prisma.invitation.updateMany({
      where: { id, status: "pending" },
      data: { status: "canceled" },
    });
    return true;
  },

  /** Any organization: the link itself is the secret. */
  findForAccept(id: string) {
    return prisma.invitation.findUnique({
      where: { id },
      include: { ...invitationInclude, organization: { select: { name: true } } },
    });
  },

  /**
   * Accepts in one transaction: marks the invitation used (only if it is still pending, so two
   * accepts cannot both win), creates the membership and CustomerAccess, and switches the
   * session to the organization. Returns false when the invitation was no longer pending.
   */
  accept(input: {
    invitationId: string;
    organizationId: string;
    userId: string;
    role: string;
    customerId: string | null;
    sessionId: string | null;
    now: Date;
  }): Promise<boolean> {
    return prisma.$transaction(async (tx) => {
      const { count } = await tx.invitation.updateMany({
        where: { id: input.invitationId, ...pendingWhere(input.now) },
        data: { status: "accepted" },
      });
      if (count === 0) return false;

      const existing = await tx.member.findUnique({
        where: {
          organizationId_userId: { organizationId: input.organizationId, userId: input.userId },
        },
        select: { id: true },
      });
      // Already a member (another invitation was accepted first): keep the membership as it is.
      if (!existing) {
        await tx.member.create({
          data: {
            id: randomUUID(),
            organizationId: input.organizationId,
            userId: input.userId,
            role: input.role,
          },
        });
        if (input.customerId) {
          await tx.customerAccess.create({
            data: {
              organizationId: input.organizationId,
              userId: input.userId,
              customerId: input.customerId,
            },
          });
        }
      }
      if (input.sessionId) {
        await tx.session.update({
          where: { id: input.sessionId },
          data: { activeOrganizationId: input.organizationId },
        });
      }
      return true;
    });
  },
};

export type InvitationRepository = typeof invitationRepository;
