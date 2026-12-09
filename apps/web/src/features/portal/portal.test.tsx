import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { renderAt, startMockServer } from "@/features/work-orders/test-utils";
import { me } from "@/mocks/data";

const server = startMockServer();

const signedInAsCustomer = () =>
  server.use(
    http.get("*/api/v1/me", () =>
      HttpResponse.json({ ...me, role: "customer", customerId: "c-1" }),
    ),
  );

/** Fails the first load and its two retries, then answers as usual. */
const failingOnce = (path: string) => {
  let calls = 0;
  server.use(
    http.get(`*/api/v1/portal/${path}`, () => {
      calls += 1;
      return calls <= 3 ? new HttpResponse(null, { status: 500 }) : undefined;
    }),
  );
};

const emptyPage = (path: string) =>
  server.use(
    http.get(`*/api/v1/portal/${path}`, () =>
      HttpResponse.json({ items: [], page: 1, pageSize: 20, total: 0 }),
    ),
  );

// jsdom ignores media queries, so the table and the mobile cards are both rendered: read the table.
const orderRows = async () => {
  const table = await screen.findByRole("table", { name: "Orders" });
  return within(table).getAllByRole<HTMLTableRowElement>("row").slice(1);
};

describe("portal: my machines", () => {
  it("shows the customer's own active machines with last service and open orders", async () => {
    signedInAsCustomer();
    renderAt("/portal");

    const list = await screen.findByRole("list", { name: "Machines" });
    const cards = within(list).getAllByRole("article");
    expect(cards.map((card) => within(card).getByRole("heading").textContent)).toEqual([
      "Mixer",
      "Oven 2",
    ]);
    expect(cards[1]?.textContent).toContain("Rational iCombi Pro 10");
    expect(cards[1]?.textContent).toContain("Last service:Oct 2, 2026");
    expect(cards[1]?.textContent).toContain("1 open order");
    // Nothing internal: serial numbers and notes stay with the staff.
    expect(list.textContent).not.toContain("E11SI2203154");
  });

  it("explains an empty list", async () => {
    signedInAsCustomer();
    emptyPage("machines");
    renderAt("/portal");

    expect(await screen.findByText("No machines registered yet")).toBeDefined();
    expect(screen.getByText("Contact your service company to add your machines.")).toBeDefined();
  });

  it("offers to try again when loading fails", async () => {
    signedInAsCustomer();
    failingOnce("machines");
    renderAt("/portal");

    const retry = await screen.findByRole("button", { name: "Try again" }, { timeout: 5000 });
    expect(screen.getByText("Could not load your machines")).toBeDefined();
    await userEvent.click(retry);
    expect(await screen.findByRole("list", { name: "Machines" })).toBeDefined();
  });

  it("is not available to staff", async () => {
    renderAt("/portal");
    expect(await screen.findByRole("heading", { name: "Page not found" })).toBeDefined();
  });
});

describe("portal: my orders", () => {
  it("lists the customer's orders, most recently updated first, in customer words", async () => {
    signedInAsCustomer();
    renderAt("/portal/orders");

    const rows = await orderRows();
    expect(rows.map((row) => row.cells[0]?.textContent)).toEqual([
      "WO-1004",
      "WO-1002",
      "WO-0987",
      "WO-0912",
    ]);
    expect(rows[0]?.textContent).toContain("Received");
    expect(rows[1]?.textContent).toContain("In progress");
    expect(rows[2]?.textContent).toContain("Completed");
  });

  it("opens an order without internal details", async () => {
    signedInAsCustomer();
    const router = renderAt("/portal/orders");

    const rows = await orderRows();
    await userEvent.click(within(rows[2]!).getByRole("link", { name: "Yearly service" }));

    expect(router.state.location.pathname).toBe("/portal/orders/wo-old-2");
    const heading = await screen.findByRole("heading", { level: 1, name: "Yearly service" });
    const page = heading.closest("article")!;
    expect(page.textContent).toContain("WO-0987");
    expect(page.textContent).toContain("Completed");
    expect(page.textContent).toContain("Oven 2");
    // The technician who did it is internal.
    expect(page.textContent).not.toContain("Sara");
  });

  it("says when an order does not exist", async () => {
    signedInAsCustomer();
    renderAt("/portal/orders/nope");

    expect(await screen.findByRole("heading", { name: "Order not found" })).toBeDefined();
    const back = within(screen.getByRole("main")).getByRole("link", { name: "My orders" });
    expect(back.getAttribute("href")).toBe("/portal/orders");
  });

  it("explains an empty list", async () => {
    signedInAsCustomer();
    emptyPage("orders");
    renderAt("/portal/orders");

    expect(await screen.findByText("No orders yet")).toBeDefined();
  });

  it("offers to try again when loading fails", async () => {
    signedInAsCustomer();
    failingOnce("orders");
    renderAt("/portal/orders");

    const retry = await screen.findByRole("button", { name: "Try again" }, { timeout: 5000 });
    expect(screen.getByText("Could not load your orders")).toBeDefined();
    await userEvent.click(retry);
    expect(await orderRows()).toHaveLength(4);
  });
});

describe("portal: request service", () => {
  it("sends a request from a machine card and shows it first in My orders", async () => {
    signedInAsCustomer();
    const router = renderAt("/portal");

    await userEvent.click(await screen.findByRole("link", { name: "Request service for Oven 2" }));
    // The panel and My orders load as their own chunks: allow for a busy test run.
    const panel = await screen.findByRole("dialog", { name: "Request service" }, { timeout: 3000 });
    // The select remounts when the machines arrive: query it again each time.
    await waitFor(
      () => expect(within(panel).getByLabelText<HTMLSelectElement>("Machine").value).toBe("m-1"),
      { timeout: 3000 },
    );
    await userEvent.type(within(panel).getByLabelText("What is wrong?"), "Door does not close");
    await userEvent.type(within(panel).getByLabelText("Details"), "Since this morning");
    await userEvent.click(within(panel).getByRole("button", { name: "Send request" }));

    const sent = await screen.findByText("Request sent.", {}, { timeout: 3000 });
    expect(router.state.location.pathname).toBe("/portal/orders");
    expect(sent.closest("div")?.textContent).toContain("WO-1005 is first in your orders.");
    const rows = await orderRows();
    expect(rows[0]?.textContent).toContain("Door does not close");
    expect(rows[0]?.textContent).toContain("Received");
  });

  it("asks for a machine and a title before sending", async () => {
    signedInAsCustomer();
    renderAt("/portal/request");

    const panel = await screen.findByRole("dialog", { name: "Request service" });
    await waitFor(() =>
      expect(within(panel).getByLabelText<HTMLSelectElement>("Machine").disabled).toBe(false),
    );
    await userEvent.click(within(panel).getByRole("button", { name: "Send request" }));

    expect(document.getElementById("machineId-error")?.textContent).toBe("Choose a machine");
    expect(within(panel).getByText("Tell us what is wrong")).toBeDefined();
    await waitFor(() => expect(document.activeElement?.id).toBe("machineId"));
  });

  it("shows the API's field error", async () => {
    signedInAsCustomer();
    server.use(
      http.post("*/api/v1/portal/orders", () =>
        HttpResponse.json(
          {
            type: "about:blank",
            title: "Validation failed",
            status: 400,
            code: "VALIDATION_FAILED",
            errors: [{ path: "machineId", message: "Machine is archived" }],
          },
          { status: 400, headers: { "Content-Type": "application/problem+json" } },
        ),
      ),
    );
    renderAt("/portal/request?machine=m-1");

    const panel = await screen.findByRole("dialog", { name: "Request service" });
    await waitFor(() =>
      expect(within(panel).getByLabelText<HTMLSelectElement>("Machine").value).toBe("m-1"),
    );
    await userEvent.type(within(panel).getByLabelText("What is wrong?"), "Noise");
    await userEvent.click(within(panel).getByRole("button", { name: "Send request" }));

    expect(await within(panel).findByText("Machine is archived")).toBeDefined();
  });

  it("closes on Cancel and returns to My machines", async () => {
    signedInAsCustomer();
    const router = renderAt("/portal");

    await userEvent.click(await screen.findByRole("link", { name: "Request service" }));
    const panel = await screen.findByRole("dialog", { name: "Request service" });
    await userEvent.click(within(panel).getByRole("button", { name: "Cancel" }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/portal"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
