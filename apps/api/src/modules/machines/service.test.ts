import { describe, expect, it, vi } from "vitest";
import type { Actor } from "../../middleware/authenticate";
import type { MachineRepository, MachineRow } from "./repository";
import { createMachineService } from "./service";

const row: MachineRow = {
  id: "m1",
  organizationId: "org1",
  customerId: "c1",
  customer: { id: "c1", name: "Nordic Bakery" },
  name: "Oven 2",
  model: null,
  serialNumber: null,
  location: null,
  installedOn: new Date("2022-03-15"),
  notes: null,
  hourMeter: null,
  nextServiceHours: null,
  archivedAt: null,
  workOrders: [{ completedAt: new Date("2026-10-02T14:00:00Z") }],
  createdAt: new Date("2026-12-01T10:00:00Z"),
  updatedAt: new Date("2026-12-01T10:00:00Z"),
};

const fakeRepository = () =>
  ({
    list: vi.fn().mockResolvedValue({ items: [row], total: 1 }),
    findById: vi.fn().mockResolvedValue(row),
    countOpenOrders: vi.fn().mockResolvedValue(2),
    countOrders: vi.fn().mockResolvedValue(0),
    serialTaken: vi.fn().mockResolvedValue(false),
    findCustomer: vi.fn().mockResolvedValue({ archivedAt: null }),
    create: vi.fn().mockResolvedValue(row),
    update: vi.fn().mockResolvedValue(row),
    setArchived: vi.fn().mockResolvedValue(row),
    history: vi.fn().mockResolvedValue({ items: [], total: 0 }),
  }) satisfies MachineRepository;

const actor = (role: Actor["role"]): Actor => ({
  userId: "u1",
  organizationId: "org1",
  role,
  customerId: null,
});

describe("machine service", () => {
  it("returns plain install dates and the last service time", async () => {
    const detail = await createMachineService(fakeRepository()).get(actor("owner"), "m1");

    expect(detail).toMatchObject({
      installedOn: "2022-03-15",
      lastServiceAt: "2026-10-02T14:00:00.000Z",
      openOrderCount: 2,
    });
  });

  it("sends only the fields of an update, with empty ones as null", async () => {
    const repository = fakeRepository();

    await createMachineService(repository).update(actor("dispatcher"), "m1", {
      location: "",
      installedOn: "",
      notes: "Filter changed",
      hourMeter: "2460",
      nextServiceHours: "",
    });

    expect(repository.update).toHaveBeenCalledWith("org1", "m1", {
      location: null,
      installedOn: null,
      notes: "Filter changed",
      hourMeter: 2460,
      nextServiceHours: null,
    });
    expect(repository.findCustomer).not.toHaveBeenCalled();
  });

  it("narrows the history to the technician's own orders", async () => {
    const repository = fakeRepository();

    await createMachineService(repository).history(actor("technician"), "m1", {
      page: 1,
      pageSize: 20,
    });

    expect(repository.history).toHaveBeenCalledWith("org1", "m1", {
      skip: 0,
      take: 20,
      assigneeId: "u1",
    });
  });

  it("refuses customer users, who use the portal, without querying (FO-045)", async () => {
    const repository = fakeRepository();
    const service = createMachineService(repository);

    await expect(
      service.list(actor("customer"), { page: 1, pageSize: 20, includeArchived: false }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(service.get(actor("customer"), "m1")).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(repository.list).not.toHaveBeenCalled();
    expect(repository.findById).not.toHaveBeenCalled();
  });

  it("blocks a move when the machine has any orders, and skips the check when it stays", async () => {
    const repository = fakeRepository();
    repository.countOrders.mockResolvedValue(1);
    const service = createMachineService(repository);

    await expect(service.update(actor("owner"), "m1", { customerId: "c2" })).rejects.toMatchObject({
      code: "VALIDATION_FAILED",
    });
    expect(repository.countOrders).toHaveBeenCalledWith("org1", "m1");
    expect(repository.update).not.toHaveBeenCalled();

    repository.countOrders.mockClear();
    await service.update(actor("owner"), "m1", { customerId: "c1", name: "Oven 3" });
    expect(repository.countOrders).not.toHaveBeenCalled();
    expect(repository.update).toHaveBeenCalled();
  });
});
