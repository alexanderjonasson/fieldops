import { describe, expect, it } from "vitest";
import { createChecklistItemInputSchema, updateChecklistItemInputSchema } from "./checklist";
import { createTimeEntryInputSchema, timeEntrySchema } from "./time-entries";

describe("checklist inputs", () => {
  it("trims the label and refuses an empty one", () => {
    expect(createChecklistItemInputSchema.parse({ label: "  Test run 10 min " })).toEqual({
      label: "Test run 10 min",
    });
    expect(createChecklistItemInputSchema.safeParse({ label: "   " }).success).toBe(false);
  });

  it("updates label or done, but not nothing", () => {
    expect(updateChecklistItemInputSchema.parse({ done: true })).toEqual({ done: true });
    expect(updateChecklistItemInputSchema.safeParse({}).success).toBe(false);
  });
});

describe("time entry inputs", () => {
  it("needs whole minutes above 0 and at most a day", () => {
    for (const minutes of [0, -15, 1.5, 24 * 60 + 1]) {
      expect(createTimeEntryInputSchema.safeParse({ minutes }).success).toBe(false);
    }
    expect(createTimeEntryInputSchema.parse({ minutes: 30 })).toEqual({ minutes: 30, note: "" });
  });

  it("rejects a work day in the future, but takes today and a past day (FO-074)", () => {
    const today = new Date().toISOString().slice(0, 10);
    expect(createTimeEntryInputSchema.parse({ minutes: 30, workedOn: today }).workedOn).toBe(today);
    expect(
      createTimeEntryInputSchema.safeParse({ minutes: 30, workedOn: "2020-01-01" }).success,
    ).toBe(true);
    const future = createTimeEntryInputSchema.safeParse({ minutes: 30, workedOn: "2999-01-01" });
    expect(future.error?.issues.map(({ path, message }) => ({ path, message }))).toEqual([
      { path: ["workedOn"], message: "Work day cannot be in the future" },
    ]);
  });

  it("takes the work day as a plain date", () => {
    expect(
      createTimeEntryInputSchema.safeParse({ minutes: 30, workedOn: "2026-12-08" }).success,
    ).toBe(true);
    expect(
      createTimeEntryInputSchema.safeParse({ minutes: 30, workedOn: "2026-12-08T10:00:00Z" })
        .success,
    ).toBe(false);
    expect(
      timeEntrySchema.safeParse({
        id: "t-1",
        minutes: 30,
        workedOn: "2026-12-08",
        note: "",
        user: { id: "u-1", name: "Ali K." },
        createdAt: "2026-12-08T10:00:00.000Z",
      }).success,
    ).toBe(true);
  });
});
