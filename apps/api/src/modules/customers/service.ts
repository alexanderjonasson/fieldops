import type {
  CreateCustomerInput,
  Customer,
  CustomerListQuery,
  Paginated,
  UpdateCustomerInput,
} from "@fieldops/shared";
import type { Customer as CustomerRow } from "../../generated/prisma/client";
import { notFound } from "../../lib/errors";
import type { Actor } from "../../middleware/authenticate";
import { assertCan } from "../auth/permissions";
import {
  customerRepository,
  type CustomerData,
  type CustomerRepository,
  type CustomerScope,
} from "./repository";

export const toCustomer = (row: CustomerRow): Customer => ({
  id: row.id,
  name: row.name,
  orgNumber: row.orgNumber,
  address: row.address,
  contactEmail: row.contactEmail,
  phone: row.phone,
  archivedAt: row.archivedAt?.toISOString() ?? null,
  createdAt: row.createdAt.toISOString(),
});

/** An empty optional field clears it: stored as null, not "". */
const blankToNull = (value: string | undefined) => (value ? value : null);

const toData = (input: CreateCustomerInput): CustomerData => ({
  name: input.name,
  orgNumber: blankToNull(input.orgNumber),
  address: blankToNull(input.address),
  contactEmail: blankToNull(input.contactEmail),
  phone: blankToNull(input.phone),
});

/** Only the fields that were sent, so a PATCH leaves the others alone. */
const toPartialData = (input: UpdateCustomerInput): Partial<CustomerData> => {
  const data: Partial<CustomerData> = {};
  if (input.name !== undefined) data.name = input.name;
  for (const field of ["orgNumber", "address", "contactEmail", "phone"] as const) {
    if (input[field] !== undefined) data[field] = blankToNull(input[field]);
  }
  return data;
};

export const createCustomerService = (repository: CustomerRepository) => {
  /**
   * Customer users only see their own customer. Without a linked customer they see nothing,
   * and the scope matches no row.
   */
  const scopeFor = (actor: Actor): CustomerScope | null => {
    if (actor.role !== "customer") return { organizationId: actor.organizationId };
    return actor.customerId
      ? { organizationId: actor.organizationId, customerId: actor.customerId }
      : null;
  };

  const setArchived = async (actor: Actor, id: string, archived: boolean) => {
    assertCan(actor.role, { customer: ["archive"] });
    const row = await repository.setArchived(actor.organizationId, id, archived);
    if (!row) throw notFound("Customer");
    return toCustomer(row);
  };

  return {
    async list(actor: Actor, query: CustomerListQuery): Promise<Paginated<Customer>> {
      assertCan(actor.role, { customer: ["read"] });
      const { page, pageSize } = query;
      const scope = scopeFor(actor);
      const { items, total } = scope
        ? await repository.list(scope, {
            q: query.q,
            includeArchived: query.includeArchived,
            skip: (page - 1) * pageSize,
            take: pageSize,
          })
        : { items: [], total: 0 };
      return { items: items.map(toCustomer), page, pageSize, total };
    },

    async get(actor: Actor, id: string): Promise<Customer> {
      assertCan(actor.role, { customer: ["read"] });
      const scope = scopeFor(actor);
      const row = scope ? await repository.findById(scope, id) : null;
      if (!row) throw notFound("Customer");
      return toCustomer(row);
    },

    async create(actor: Actor, input: CreateCustomerInput): Promise<Customer> {
      assertCan(actor.role, { customer: ["create"] });
      return toCustomer(await repository.create(actor.organizationId, toData(input)));
    },

    async update(actor: Actor, id: string, input: UpdateCustomerInput): Promise<Customer> {
      assertCan(actor.role, { customer: ["update"] });
      const row = await repository.update(
        { organizationId: actor.organizationId },
        id,
        toPartialData(input),
      );
      if (!row) throw notFound("Customer");
      return toCustomer(row);
    },

    /**
     * Hides the customer from lists and pickers. Its work orders and machines stay as they are;
     * it just cannot get new ones (US-10).
     */
    async archive(actor: Actor, id: string): Promise<Customer> {
      return setArchived(actor, id, true);
    },

    async restore(actor: Actor, id: string): Promise<Customer> {
      return setArchived(actor, id, false);
    },
  };
};

export const customerService = createCustomerService(customerRepository);
