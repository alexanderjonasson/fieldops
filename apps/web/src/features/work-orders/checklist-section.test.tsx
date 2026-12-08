import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { checklists, me } from "@/mocks/data";
import { renderAt, startMockServer } from "./test-utils";

startMockServer();

const checklist = async () => within(await screen.findByRole("region", { name: /Checklist/ }));

const openOrder = async (path = "/orders/wo-2") => {
  renderAt(path);
  await screen.findByRole("heading", { level: 1 });
  const section = await checklist();
  await section.findByRole("list");
  return section;
};

describe("work order checklist", () => {
  it("shows progress and blocks Mark completed until every item is done", async () => {
    const section = await openOrder();
    expect(screen.getByRole("heading", { name: "Checklist 2 / 4" })).toBeDefined();
    const complete = screen.getByRole("button", { name: "Mark completed" });
    expect(complete).toHaveProperty("disabled", true);
    expect(
      screen.getByText("Finish the checklist to mark the order completed (2 left)."),
    ).toBeDefined();

    await userEvent.click(section.getByLabelText("Replace control board"));
    await userEvent.click(section.getByLabelText("Test run 10 min"));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Mark completed" })).toHaveProperty(
        "disabled",
        false,
      ),
    );
    expect(screen.getByRole("heading", { name: "Checklist 4 / 4" })).toBeDefined();
    await userEvent.click(screen.getByRole("button", { name: "Mark completed" }));
    expect(await screen.findByText("Completed")).toBeDefined();
  });

  it("lets the office add and remove items", async () => {
    renderAt("/orders/wo-4");
    const section = await checklist();
    expect(await section.findByText("No checklist for this order.")).toBeDefined();

    await userEvent.type(section.getByLabelText("New checklist item"), "Check oil level");
    await userEvent.click(section.getByRole("button", { name: "Add" }));
    expect(await section.findByLabelText("Check oil level")).toBeDefined();
    expect(checklists.get("wo-4")?.map((item) => item.label)).toEqual(["Check oil level"]);

    await userEvent.click(section.getByRole("button", { name: 'Remove "Check oil level"' }));
    expect(await section.findByText("No checklist for this order.")).toBeDefined();
  });

  it("refuses an empty item before sending it", async () => {
    renderAt("/orders/wo-4");
    const section = await checklist();
    await section.findByText("No checklist for this order.");

    await userEvent.click(section.getByRole("button", { name: "Add" }));
    expect(section.getByText("Write what needs to be done")).toBeDefined();
  });

  it("lets the assigned technician tick but not plan", async () => {
    Object.assign(me, {
      user: { id: "u-ali", name: "Ali K.", email: "ali@example.test" },
      role: "technician",
    });
    const section = await openOrder();

    expect(section.getByLabelText<HTMLInputElement>("Test run 10 min").disabled).toBe(false);
    expect(section.queryByLabelText("New checklist item")).toBeNull();
    expect(section.queryByRole("button", { name: /Remove/ })).toBeNull();
  });
});
