import type { Customer as CustomerRow, Prisma } from "../../generated/prisma/client";
import { prisma } from "../../db/client";
import { containsText } from "../../lib/search";

/**
 * Which customers a query may touch. Always carries the actor's organization (ADR-008);
 * `customerId` narrows it further for users with the customer role.
 */
export type CustomerScope = { organizationId: string; customerId?: string };

export type CustomerData = {
  name: string;
  orgNumber: string | null;
  address: string | null;
  contactEmail: string | null;
  phone: string | null;
};

export type CustomerListFilter = {
  q?: string | undefined;
  includeArchived: boolean;
  skip: number;
  take: number;
};

const scoped = ({ organizationId, customerId }: CustomerScope): Prisma.CustomerWhereInput => ({
  organizationId,
  ...(customerId ? { id: customerId } : {}),
});

const search = (q: string): Prisma.CustomerWhereInput => ({
  OR: (["name", "orgNumber", "contactEmail", "phone"] as const).map((field) => ({
    [field]: containsText(q),
  })),
});

export const customerRepository = {
  async list(scope: CustomerScope, filter: CustomerListFilter) {
    const where: Prisma.CustomerWhereInput = {
      ...scoped(scope),
      ...(filter.includeArchived ? {} : { archivedAt: null }),
      ...(filter.q ? search(filter.q) : {}),
    };
    const [items, total] = await prisma.$transaction([
      prisma.customer.findMany({
        where,
        orderBy: [{ name: "asc" }, { id: "asc" }],
        skip: filter.skip,
        take: filter.take,
      }),
      prisma.customer.count({ where }),
    ]);
    return { items, total };
  },

  findById(scope: CustomerScope, id: string): Promise<CustomerRow | null> {
    return prisma.customer.findFirst({ where: { ...scoped(scope), id } });
  },

  create(organizationId: string, data: CustomerData): Promise<CustomerRow> {
    return prisma.customer.create({ data: { ...data, organizationId } });
  },

  /** Returns null when the customer is not in scope, so it reads as "not found". */
  async update(
    scope: CustomerScope,
    id: string,
    data: Partial<CustomerData>,
  ): Promise<CustomerRow | null> {
    const { count } = await prisma.customer.updateMany({ where: { ...scoped(scope), id }, data });
    return count === 0 ? null : this.findById(scope, id);
  },

  /**
   * Archives or restores. Archiving an archived customer keeps the first archivedAt.
   * Returns null when the customer is not in the organization.
   */
  async setArchived(
    organizationId: string,
    id: string,
    archived: boolean,
  ): Promise<CustomerRow | null> {
    await prisma.customer.updateMany({
      where: { organizationId, id, archivedAt: archived ? null : { not: null } },
      data: { archivedAt: archived ? new Date() : null },
    });
    return this.findById({ organizationId }, id);
  },
};

export type CustomerRepository = typeof customerRepository;
