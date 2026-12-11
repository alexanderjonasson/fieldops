import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { me, timeEntries } from "@/mocks/data";
import { renderAt, startMockServer } from "./test-utils";
import { formatMinutes } from "./format-minutes";

startMockServer();

const timeSection = async (path = "/orders/wo-2") => {
  renderAt(path);
  return within(await screen.findByRole("region", { name: /^Time( |$)/ }));
};

const signInAsAli = () =>
  Object.assign(me, {
    user: { id: "u-ali", name: "Ali K.", email: "ali@example.test" },
    role: "technician",
  });

describe("formatMinutes", () => {
  it("reads like the design", () => {
    expect(formatMinutes(30)).toBe("30 min");
    expect(formatMinutes(60)).toBe("1 h");
    expect(formatMinutes(90)).toBe("1 h 30 min");
  });
});

describe("work order time entries", () => {
  it("shows the total and the entries, newest first", async () => {
    const section = await timeSection();
    expect(await screen.findByRole("heading", { name: "Time 1 h 30 min" })).toBeDefined();
    // Date, technician, note and time; the header row comes first.
    const rows = section
      .getAllByRole("row")
      .slice(1)
      .map((row) => {
        const cells = within(row).getAllByRole("cell");
        return [0, 2, 3].map((index) => cells[index]?.textContent).join(" · ");
      });
    expect(rows).toEqual(["Dec 6 · Ordered part · 30 min", "Dec 5 · Troubleshooting · 1 h"]);
  });

  it("lets the assigned technician log time", async () => {
    signInAsAli();
    const section = await timeSection();
    await section.findByRole("table", { name: "Logged time" });

    await userEvent.click(section.getByRole("button", { name: "Add time" }));
    await userEvent.type(section.getByLabelText("Minutes"), "45");
    await userEvent.clear(section.getByLabelText("Day"));
    await userEvent.type(section.getByLabelText("Day"), "2026-12-07");
    await userEvent.type(section.getByLabelText("Note (optional)"), "Fitted the board");
    await userEvent.click(section.getByRole("button", { name: "Log time" }));

    expect(await screen.findByRole("heading", { name: "Time 2 h 15 min" })).toBeDefined();
    const row = section.getByRole("row", { name: /^Dec 7 Ali K\./ });
    expect(within(row).getByRole("cell", { name: "45 min" })).toBeDefined();
    expect(timeEntries.get("wo-2")?.[0]).toMatchObject({ minutes: 45, workedOn: "2026-12-07" });
  });

  it("refuses 0 minutes before sending", async () => {
    signInAsAli();
    const section = await timeSection();
    await section.findByRole("table", { name: "Logged time" });

    await userEvent.click(section.getByRole("button", { name: "Add time" }));
    await userEvent.type(section.getByLabelText("Minutes"), "0");
    await userEvent.click(section.getByRole("button", { name: "Log time" }));

    expect(section.getByText("Must be more than 0 minutes")).toBeDefined();
    expect(timeEntries.get("wo-2")).toHaveLength(2);
  });

  it("offers removing only your own entries", async () => {
    // Maria (dispatcher) can log time but did not log these.
    const section = await timeSection();
    await section.findByRole("table", { name: "Logged time" });
    expect(section.getByRole("button", { name: "Add time" })).toBeDefined();
    expect(section.queryByRole("button", { name: /Remove/ })).toBeNull();
  });

  it("lets you remove your own entry", async () => {
    signInAsAli();
    const section = await timeSection();
    await section.findByRole("table", { name: "Logged time" });

    await userEvent.click(section.getByRole("button", { name: "Remove 30 min on Dec 6" }));
    const heading = await screen.findByRole("heading", { name: "Time 1 h" });
    await waitFor(() => expect(document.activeElement).toBe(heading));
  });

  it("moves focus into the form and back to Add time", async () => {
    signInAsAli();
    const section = await timeSection();
    await section.findByRole("table", { name: "Logged time" });

    await userEvent.click(section.getByRole("button", { name: "Add time" }));
    expect(document.activeElement).toBe(section.getByLabelText("Minutes"));
    await userEvent.click(section.getByRole("button", { name: "Cancel" }));
    expect(document.activeElement).toBe(section.getByRole("button", { name: "Add time" }));
  });

  it("does not let a technician log time on someone else's order", async () => {
    Object.assign(me, {
      user: { id: "u-sara", name: "Sara L.", email: "sara@example.test" },
      role: "technician",
    });
    const section = await timeSection();
    await section.findByRole("table", { name: "Logged time" });
    expect(section.queryByRole("button", { name: "Add time" })).toBeNull();
  });
});
