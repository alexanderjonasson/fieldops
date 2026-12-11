import { describe, expect, it } from "vitest";
import { formatHours, isServiceDue } from "./format";

describe("machine hours", () => {
  it("is due from 50 h before the next service, and needs both readings", () => {
    expect(isServiceDue({ hourMeter: 2449, nextServiceHours: 2500 })).toBe(false);
    expect(isServiceDue({ hourMeter: 2450, nextServiceHours: 2500 })).toBe(true);
    expect(isServiceDue({ hourMeter: 2620, nextServiceHours: 2500 })).toBe(true);
    expect(isServiceDue({ hourMeter: null, nextServiceHours: 2500 })).toBe(false);
    expect(isServiceDue({ hourMeter: 2620, nextServiceHours: null })).toBe(false);
    expect(formatHours(12460)).toBe("12,460 h");
  });
});
