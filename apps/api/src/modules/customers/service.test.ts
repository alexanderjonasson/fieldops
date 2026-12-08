import { describe, expect, it, vi } from "vitest";
import type { Customer as CustomerRow } from "../../generated/prisma/client";
import { DomainError } from "../../lib/errors";
import type { Actor } from "../../middleware/authenticate";
import type { CustomerRepository } from "./repository";
import { createCustomerService } from "./service";

const row: CustomerRow = {
  id: "c1",
  organizationId: "org1",
  name: "Nordic Bakery AB",
  orgNumber: null,
  address: null,
  contactEmail: null,
  phone: null,
  archivedAt: null,
  createdAt: new Date("2026-12-01T10:00:00Z"),
  updatedAt: new Date("2026-12-01T10:00:00Z"),
};

const fakeRepository = () =>
  ({
    list: vi.fn().mockResolvedValue({ items: [row], total: 1 }),
    findById: vi.fn().mockResolvedValue(row),
    create: vi.fn().mockResolvedValue(row),
    update: vi.fn().mockResolvedValue(row),
    setArchived: vi.fn().mockResolvedValue(row),
  }) satisfies CustomerRepository;

const actor = (role: Actor["role"], customerId: string | null = null): Actor => ({
  userId: "u1",
  organizationId: "org1",
  role,
  customerId,
});

const query = { page: 2, pageSize: 10, includeArchived: false };

describe("customer service", () => {
  it("scopes every list to the actor's organization and turns the page into skip/take", async () => {
    const repository = fakeRepository();

    const result = await createCustomerService(repository).list(actor("dispatcher"), query);

    expect(repository.list).toHaveBeenCalledWith(
      { organizationId: "org1" },
      { q: undefined, includeArchived: false, skip: 10, take: 10 },
    );
    expect(result).toMatchObject({ page: 2, pageSize: 10, total: 1 });
    expect(result.items[0]?.createdAt).toBe("2026-12-01T10:00:00.000Z");
  });

  it("narrows customer users to their own customer", async () => {
    const repository = fakeRepository();

    await createCustomerService(repository).list(actor("customer", "c1"), query);

    expect(repository.list).toHaveBeenCalledWith(
      { organizationId: "org1", customerId: "c1" },
      expect.anything(),
    );
  });

  it("gives an unlinked customer user nothing, without querying", async () => {
    const repository = fakeRepository();
    const service = createCustomerService(repository);

    expect((await service.list(actor("customer"), query)).total).toBe(0);
    await expect(service.get(actor("customer"), "c1")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(repository.list).not.toHaveBeenCalled();
    expect(repository.findById).not.toHaveBeenCalled();
  });

  it("stores empty optional fields as null and leaves unsent fields out of an update", async () => {
    const repository = fakeRepository();
    const service = createCustomerService(repository);

    await service.create(actor("owner"), { name: "Nordic Bakery AB", phone: "" });
    expect(repository.create).toHaveBeenCalledWith("org1", {
      name: "Nordic Bakery AB",
      orgNumber: null,
      address: null,
      contactEmail: null,
      phone: null,
    });

    await service.update(actor("owner"), "c1", { address: "" });
    expect(repository.update).toHaveBeenCalledWith({ organizationId: "org1" }, "c1", {
      address: null,
    });
  });

  it("returns 404 when the customer to update is not in scope", async () => {
    const repository = fakeRepository();
    repository.update.mockResolvedValue(null);

    await expect(
      createCustomerService(repository).update(actor("owner"), "other", { name: "X" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
  });

  it("forbids writes for technicians and customers before touching the repository", async () => {
    const repository = fakeRepository();
    const service = createCustomerService(repository);

    for (const role of ["technician", "customer"] as const) {
      await expect(service.create(actor(role), { name: "X" })).rejects.toBeInstanceOf(DomainError);
      await expect(service.update(actor(role), "c1", { name: "X" })).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
    }
    expect(repository.create).not.toHaveBeenCalled();
    expect(repository.update).not.toHaveBeenCalled();
  });
});
