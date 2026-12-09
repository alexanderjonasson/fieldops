import { prisma } from "../../db/client";
import type { Prisma } from "../../generated/prisma/client";

type Tx = Prisma.TransactionClient;

const memberSelect = {
  id: true,
  userId: true,
  role: true,
  user: { select: { name: true, email: true } },
} as const;

export type MemberListFilter = { role?: string | undefined; skip: number; take: number };

export const memberRepository = {
  async list(organizationId: string, filter: MemberListFilter) {
    const where = { organizationId, ...(filter.role ? { role: filter.role } : {}) };
    const [items, total] = await prisma.$transaction([
      prisma.member.findMany({
        where,
        select: memberSelect,
        orderBy: [{ user: { name: "asc" } }, { id: "asc" }],
        skip: filter.skip,
        take: filter.take,
      }),
      prisma.member.count({ where }),
    ]);
    return { items, total };
  },

  /** The customer each customer user belongs to, by user id. */
  async customersOf(organizationId: string, userIds: string[]) {
    const rows = await prisma.customerAccess.findMany({
      where: { organizationId, userId: { in: userIds } },
      select: { userId: true, customer: { select: { id: true, name: true } } },
    });
    return new Map(rows.map((row) => [row.userId, row.customer]));
  },

  /**
   * Runs `work` in a transaction that holds a lock on the organization, so two changes to its
   * owners cannot both pass the last-owner check (FO-057).
   */
  async withOrganizationLocked<T>(organizationId: string, work: (tx: Tx) => Promise<T>) {
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM organizations WHERE id = ${organizationId} FOR UPDATE`;
      return work(tx);
    });
  },

  find(tx: Tx, organizationId: string, id: string) {
    return tx.member.findFirst({ where: { id, organizationId }, select: memberSelect });
  },

  countOwners(tx: Tx, organizationId: string) {
    return tx.member.count({ where: { organizationId, role: "owner" } });
  },

  updateRole(tx: Tx, id: string, role: string) {
    return tx.member.update({ where: { id }, data: { role }, select: memberSelect });
  },

  /** Removes the membership and customer link, and signs the user out everywhere. */
  async remove(tx: Tx, organizationId: string, member: { id: string; userId: string }) {
    await tx.customerAccess.deleteMany({ where: { organizationId, userId: member.userId } });
    await tx.member.delete({ where: { id: member.id } });
    await tx.session.deleteMany({ where: { userId: member.userId } });
  },
};
