import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import type { WorkOrder } from "@fieldops/shared";
import { me, workOrders } from "@/mocks/data";
import { renderAt, startMockServer } from "./test-utils";

const server = startMockServer();

/** Another user saves the order after this page read it: its version moves on. */
const changeBySomeoneElse = (id: string, change: Partial<WorkOrder>) => {
  const order = workOrders.find((o) => o.id === id)!;
  Object.assign(order, change, { version: order.version + 1 });
};

const heading = (name: string) => screen.findByRole("heading", { level: 1, name });
const timeline = () => within(screen.getByRole("region", { name: "Activity" }));

describe("work order detail", () => {
  it("shows a NEW order with only the actions allowed for it, and its timeline", async () => {
    renderAt("/orders/wo-4");

    await heading("WO-1004 · Pump leaking oil");
    expect(screen.getByText("New")).toBeDefined();
    expect(screen.getByText("Storgatan 1, Lund")).toBeDefined();
    expect(screen.getByRole("button", { name: "Assign" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Cancel order" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Start work" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Mark completed" })).toBeNull();

    expect(await timeline().findByText("Created work order")).toBeDefined();
    expect(timeline().getByText(/Maria Dispatcher/)).toBeDefined();
  });

  it("marks a service request from the portal (FO-047)", async () => {
    workOrders.find((o) => o.id === "wo-4")!.source = "CUSTOMER";
    renderAt("/orders/wo-4");

    await heading("WO-1004 · Pump leaking oil");
    expect(screen.getByText("Customer request")).toBeDefined();
    expect(screen.getByText(/^Requested in the portal/)).toBeDefined();
  });

  it("assigns a technician from the dialog", async () => {
    renderAt("/orders/wo-4");
    await heading("WO-1004 · Pump leaking oil");

    await userEvent.click(screen.getByRole("button", { name: "Assign" }));
    const dialog = await screen.findByRole("dialog", { name: "Assign WO-1004" });
    await waitFor(() =>
      expect(within(dialog).getByLabelText<HTMLSelectElement>("Technician").disabled).toBe(false),
    );
    await userEvent.selectOptions(within(dialog).getByLabelText("Technician"), "u-ali");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByText("Assigned")).toBeDefined();
    expect(screen.getByRole("button", { name: "Reassign" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Start work" })).toBeDefined();
    expect(await timeline().findByText("Assigned to Ali K.")).toBeDefined();
  });

  it("moves an order in progress to waiting for parts", async () => {
    renderAt("/orders/wo-2");
    await heading("WO-1002 · Display error E12");
    expect(screen.getByRole("button", { name: "Mark completed" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Start work" })).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Waiting for parts" }));

    expect(await screen.findByRole("button", { name: "Resume work" })).toBeDefined();
    expect(screen.getByText("Waiting for parts")).toBeDefined();
    expect(await timeline().findByText("In progress → Waiting for parts")).toBeDefined();
  });

  it("announces the new status and moves focus to the next action (FO-073)", async () => {
    renderAt("/orders/wo-2");
    await heading("WO-1002 · Display error E12");

    screen.getByRole("button", { name: "Waiting for parts" }).focus();
    await userEvent.keyboard("{Enter}");

    const resume = await screen.findByRole("button", { name: "Resume work" });
    expect(screen.getByRole("status").textContent).toBe("Status changed to Waiting for parts");
    await waitFor(() => expect(document.activeElement).toBe(resume));
  });

  it("moves focus to the heading when no action is left (FO-073)", async () => {
    renderAt("/orders/wo-4");
    const title = await heading("WO-1004 · Pump leaking oil");

    await userEvent.click(screen.getByRole("button", { name: "Cancel order" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Cancel this work order?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel order" }));

    expect(await screen.findByText("Status changed to Cancelled")).toBeDefined();
    await waitFor(() => expect(document.activeElement).toBe(title));
  });

  it("cancels only after confirming", async () => {
    renderAt("/orders/wo-4");
    await heading("WO-1004 · Pump leaking oil");

    await userEvent.click(screen.getByRole("button", { name: "Cancel order" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Cancel this work order?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel order" }));

    expect(await screen.findByText("Cancelled")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Cancel order" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Assign" })).toBeNull();
  });

  it("opens a reload dialog on a version conflict and never overwrites the other change", async () => {
    renderAt("/orders/wo-2");
    await heading("WO-1002 · Display error E12");
    changeBySomeoneElse("wo-2", { status: "CANCELLED" });

    await userEvent.click(screen.getByRole("button", { name: "Waiting for parts" }));

    const dialog = await screen.findByRole("alertdialog", { name: "This work order was changed" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Reload" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    // The other person's change is on screen, and the mock order kept it.
    expect(await screen.findByText("Cancelled")).toBeDefined();
    expect(workOrders.find((order) => order.id === "wo-2")?.status).toBe("CANCELLED");
  });

  it("closes the assign form and shows the reload dialog on a conflict", async () => {
    renderAt("/orders/wo-4");
    await heading("WO-1004 · Pump leaking oil");
    changeBySomeoneElse("wo-4", { title: "Pump leaking oil" });

    await userEvent.click(screen.getByRole("button", { name: "Assign" }));
    const form = await screen.findByRole("dialog", { name: "Assign WO-1004" });
    await waitFor(() =>
      expect(within(form).getByLabelText<HTMLSelectElement>("Technician").disabled).toBe(false),
    );
    await userEvent.selectOptions(within(form).getByLabelText("Technician"), "u-ali");
    await userEvent.click(within(form).getByRole("button", { name: "Save" }));

    expect(
      await screen.findByRole("alertdialog", { name: "This work order was changed" }),
    ).toBeDefined();
    expect(screen.queryByRole("dialog", { name: "Assign WO-1004" })).toBeNull();
    expect(workOrders.find((order) => order.id === "wo-4")?.assignee).toBeNull();
  });

  it("shows only the assigned technician's own actions", async () => {
    server.use(
      http.get("*/api/v1/me", () =>
        HttpResponse.json({
          ...me,
          user: { id: "u-ali", name: "Ali K.", email: "ali@example.test" },
          role: "technician",
        }),
      ),
    );
    renderAt("/orders/wo-2");
    await heading("WO-1002 · Display error E12");

    expect(await screen.findByRole("button", { name: "Mark completed" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Reassign" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Cancel order" })).toBeNull();
    // The back link goes to My orders: technicians cannot open the full list.
    expect(screen.queryByRole("link", { name: "Work orders" })).toBeNull();
  });

  it("says when the order does not exist", async () => {
    renderAt("/orders/missing");
    expect(await heading("Work order not found")).toBeDefined();
  });
});
