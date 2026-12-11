import { describe, expect, it } from "vitest";
import {
  createMachineInputSchema,
  machineListQuerySchema,
  machineSchema,
  updateMachineInputSchema,
} from "./machines";

const issueAt = (result: { error?: { issues: { path: PropertyKey[]; message: string }[] } }) =>
  result.error?.issues.map(({ path, message }) => ({ path: path.join("."), message }));

describe("machine inputs", () => {
  it('takes hours as whole numbers, and "" to clear them', () => {
    expect(updateMachineInputSchema.parse({ hourMeter: " 2460 ", nextServiceHours: "" })).toEqual({
      hourMeter: "2460",
      nextServiceHours: "",
    });
    for (const hourMeter of ["12.5", "-3", "abc", "1000001"]) {
      expect(issueAt(updateMachineInputSchema.safeParse({ hourMeter }))?.[0]?.path).toBe(
        "hourMeter",
      );
    }
  });

  it("needs a customer and a name, and trims text", () => {
    expect(
      createMachineInputSchema.parse({ customerId: "c1", name: "  Oven 2 ", model: " iCombi " }),
    ).toEqual({ customerId: "c1", name: "Oven 2", model: "iCombi" });
    expect(issueAt(createMachineInputSchema.safeParse({ name: " " }))).toEqual([
      { path: "customerId", message: expect.any(String) as string },
      { path: "name", message: "Name is required" },
    ]);
  });

  it("takes the install date as a plain date, and accepts empty to clear it", () => {
    const input = { customerId: "c1", name: "Oven 2" };
    expect(
      createMachineInputSchema.parse({ ...input, installedOn: "2022-03-15" }).installedOn,
    ).toBe("2022-03-15");
    expect(updateMachineInputSchema.parse({ installedOn: "" })).toEqual({ installedOn: "" });
    for (const installedOn of ["2022-13-01", "15/03/2022", "2022-03-15T10:00:00Z"]) {
      expect(issueAt(createMachineInputSchema.safeParse({ ...input, installedOn }))).toEqual([
        { path: "installedOn", message: "Enter a valid date" },
      ]);
    }
  });

  it("rejects an install date in the future, but takes today (FO-069)", () => {
    const input = { customerId: "c1", name: "Oven 2" };
    const today = new Date().toISOString().slice(0, 10);
    expect(createMachineInputSchema.parse({ ...input, installedOn: today }).installedOn).toBe(
      today,
    );
    expect(
      issueAt(createMachineInputSchema.safeParse({ ...input, installedOn: "2999-01-01" })),
    ).toEqual([{ path: "installedOn", message: "Install date cannot be in the future" }]);
    expect(issueAt(updateMachineInputSchema.safeParse({ installedOn: "9999-99-99" }))).toEqual([
      { path: "installedOn", message: "Enter a valid date" },
    ]);
  });

  it("caps text lengths", () => {
    const result = createMachineInputSchema.safeParse({
      customerId: "c1",
      name: "Oven",
      serialNumber: "x".repeat(101),
      notes: "x".repeat(2001),
    });
    expect(issueAt(result)?.map((issue) => issue.path)).toEqual(["serialNumber", "notes"]);
  });

  it("lets an update change only some fields, including the customer", () => {
    expect(updateMachineInputSchema.parse({ customerId: "c2" })).toEqual({ customerId: "c2" });
    expect(updateMachineInputSchema.safeParse({ name: "" }).success).toBe(false);
  });
});

describe("machine list query", () => {
  it("defaults to active machines on page 1, and reads filters from strings", () => {
    expect(machineListQuerySchema.parse({})).toEqual({
      page: 1,
      pageSize: 20,
      includeArchived: false,
    });
    expect(
      machineListQuerySchema.parse({ customerId: "c1", includeArchived: "true", q: " oven " }),
    ).toMatchObject({ customerId: "c1", includeArchived: true, q: "oven" });
  });
});

describe("machine response", () => {
  it("allows a machine with only the required fields", () => {
    expect(
      machineSchema.safeParse({
        id: "m1",
        customer: { id: "c1", name: "Nordic Bakery" },
        name: "Oven 2",
        model: null,
        serialNumber: null,
        location: null,
        installedOn: null,
        notes: null,
        hourMeter: null,
        nextServiceHours: null,
        lastServiceAt: null,
        archivedAt: null,
        createdAt: "2026-12-08T10:00:00.000Z",
      }).success,
    ).toBe(true);
  });
});
