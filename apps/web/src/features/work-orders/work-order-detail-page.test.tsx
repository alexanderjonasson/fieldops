import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { me } from "@/mocks/data";
import { renderAt, startMockServer } from "./test-utils";

const server = startMockServer();

const heading = (name: string) => screen.findByRole("heading", { level: 1, name });
const timeline = () => within(screen.getByRole("region", { name: "Timeline" }));

describe("work order detail", () => {
  it("shows a NEW order with only the actions allowed for it, and its timeline", async () => {
    renderAt("/orders/wo-4");

    await heading("WO-1004 · Pump leaking oil");
    expect(screen.getByText("New")).toBeDefined();
    expect(screen.getByRole("button", { name: "Assign" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Cancel order" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Start work" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Mark completed" })).toBeNull();

    expect(await timeline().findByText("Created work order")).toBeDefined();
    expect(timeline().getByText(/Maria Dispatcher/)).toBeDefined();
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

  it("explains a version conflict", async () => {
    server.use(
      http.post("*/api/v1/work-orders/:id/transitions", () =>
        HttpResponse.json(
          { type: "about:blank", title: "Conflict", status: 409, code: "VERSION_CONFLICT" },
          { status: 409, headers: { "Content-Type": "application/problem+json" } },
        ),
      ),
    );
    renderAt("/orders/wo-2");
    await heading("WO-1002 · Display error E12");

    await userEvent.click(screen.getByRole("button", { name: "Mark completed" }));

    expect((await screen.findByRole("alert")).textContent).toContain("Someone else changed");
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
