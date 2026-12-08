import { prisma } from "../../db/client";

export type MemberListFilter = { role?: string | undefined; skip: number; take: number };

export const memberRepository = {
  async list(organizationId: string, filter: MemberListFilter) {
    const where = { organizationId, ...(filter.role ? { role: filter.role } : {}) };
    const [items, total] = await prisma.$transaction([
      prisma.member.findMany({
        where,
        select: {
          id: true,
          userId: true,
          role: true,
          user: { select: { name: true, email: true } },
        },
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
};
