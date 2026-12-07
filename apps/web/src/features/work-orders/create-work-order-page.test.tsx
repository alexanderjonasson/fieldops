import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { renderAt, startMockServer } from "./test-utils";

const server = startMockServer();

const customerSelect = async () => {
  // The session loads first, then the customers fill the select.
  await screen.findByRole("option", { name: "Nordic Bakery" });
  return screen.getByLabelText("Customer");
};

describe("create work order", () => {
  it("validates with the shared schema and focuses the first invalid field", async () => {
    renderAt("/orders/new");
    const select = await customerSelect();

    await userEvent.click(screen.getByRole("button", { name: "Create work order" }));

    expect(screen.getByText("This field is required")).toBeDefined();
    expect(screen.getByText("Title is required")).toBeDefined();
    expect(select.getAttribute("aria-invalid")).toBe("true");
    await waitFor(() => expect(document.activeElement).toBe(select));
  });

  it("creates the order and returns to the list", async () => {
    let body: unknown;
    server.events.on("request:start", async ({ request }) => {
      if (request.method === "POST") body = await request.clone().json();
    });
    const router = renderAt("/orders/new");

    await userEvent.selectOptions(await customerSelect(), "Lund Café");
    await userEvent.type(screen.getByLabelText("Title"), "Grinder makes noise");
    await userEvent.selectOptions(screen.getByLabelText("Priority"), "URGENT");
    await userEvent.click(screen.getByRole("button", { name: "Create work order" }));

    const table = await screen.findByRole("table", { name: "Work orders" });
    expect(router.state.location.pathname).toBe("/orders");
    expect(within(table).getByText("Grinder makes noise")).toBeDefined();
    expect(body).toEqual({
      customerId: "c-2",
      title: "Grinder makes noise",
      description: "",
      priority: "URGENT",
    });
    server.events.removeAllListeners();
  });

  it("shows field errors from the API next to the field", async () => {
    server.use(
      http.post("*/api/v1/work-orders", () =>
        HttpResponse.json(
          {
            type: "about:blank",
            title: "Validation failed",
            status: 400,
            code: "VALIDATION_FAILED",
            errors: [{ path: "customerId", message: "Customer not found" }],
          },
          { status: 400, headers: { "Content-Type": "application/problem+json" } },
        ),
      ),
    );
    renderAt("/orders/new");

    await userEvent.selectOptions(await customerSelect(), "Berg Hotel");
    await userEvent.type(screen.getByLabelText("Title"), "Check the boiler");
    await userEvent.click(screen.getByRole("button", { name: "Create work order" }));

    expect(await screen.findByText("Customer not found")).toBeDefined();
  });
});
