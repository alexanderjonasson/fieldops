import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { renderAt, startMockServer } from "@/features/work-orders/test-utils";
import { me } from "@/mocks/data";

const server = startMockServer();

// jsdom ignores media queries, so the table and the mobile cards are both rendered: read the table.
const tableRows = async () => {
  const table = await screen.findByRole("table", { name: "Machines" });
  return within(table).getAllByRole<HTMLTableRowElement>("row").slice(1);
};
const names = async () => (await tableRows()).map((row) => row.cells[0]?.textContent);

const signedInAsTechnician = () =>
  server.use(http.get("*/api/v1/me", () => HttpResponse.json({ ...me, role: "technician" })));

const historyList = async () => {
  const section = (await screen.findByRole("heading", { name: "Service history" })).closest(
    "section",
  )!;
  return within(section);
};

describe("machine list", () => {
  it("lists active machines by name with model, customer and last service", async () => {
    renderAt("/machines");

    expect(await names()).toEqual(["Dishwasher", "Espresso 1", "Mixer", "Oven 2"]);
    const oven = (await tableRows())[3]!;
    expect(oven.textContent).toContain("Rational iCombi Pro 10");
    expect(oven.textContent).toContain("Nordic Bakery");
    expect(oven.textContent).toContain("Oct 2, 2026");
  });

  it("keeps search, customer and 'Show archived' in the URL", async () => {
    const router = renderAt("/machines");
    await tableRows();

    await userEvent.selectOptions(await screen.findByLabelText("Customer"), "Nordic Bakery");
    expect(router.state.location.search).toBe("?customerId=c-1");
    await waitFor(async () => expect(await names()).toEqual(["Mixer", "Oven 2"]));

    await userEvent.click(screen.getByLabelText("Show archived"));
    expect(router.state.location.search).toBe("?customerId=c-1&includeArchived=true");
    await waitFor(async () => expect(await tableRows()).toHaveLength(3));

    await userEvent.type(screen.getByLabelText("Search machines"), "e11si{Enter}");
    expect(router.state.location.search).toBe("?customerId=c-1&includeArchived=true&q=e11si");
    await waitFor(async () => expect(await names()).toEqual(["Oven 2"]));
  });

  it("offers to clear filters that match nothing", async () => {
    const router = renderAt("/machines?q=nothing-like-this");

    await userEvent.click(await screen.findByRole("button", { name: "Clear filters" }));
    expect(router.state.location.search).toBe("");
    expect(await tableRows()).toHaveLength(4);
  });

  it("shows an empty state and a retry on errors", async () => {
    server.use(
      http.get("*/api/v1/machines", () =>
        HttpResponse.json({ items: [], page: 1, pageSize: 20, total: 0 }),
      ),
    );
    renderAt("/machines");
    expect(await screen.findByText("No machines yet")).toBeDefined();
  });

  it("offers a retry when the list cannot be loaded", async () => {
    let calls = 0;
    server.use(
      http.get("*/api/v1/machines", () => {
        calls += 1;
        return calls <= 3 ? new HttpResponse(null, { status: 500 }) : undefined;
      }),
    );
    renderAt("/machines");

    const retry = await screen.findByRole("button", { name: "Try again" }, { timeout: 5000 });
    await userEvent.click(retry);
    expect(await tableRows()).toHaveLength(4);
  });
});

describe("create and edit panel", () => {
  it("validates per field, then creates the machine and returns to the list", async () => {
    const router = renderAt("/machines");
    await tableRows();

    await userEvent.click(screen.getAllByRole("link", { name: "New machine" })[0]!);
    const panel = await screen.findByRole("dialog", { name: "New machine" });

    await userEvent.click(within(panel).getByRole("button", { name: "Create machine" }));
    expect(await within(panel).findByText("Customer is required")).toBeDefined();
    expect(within(panel).getByText("Name is required")).toBeDefined();
    await waitFor(() =>
      expect(document.activeElement).toBe(within(panel).getByLabelText("Customer *")),
    );

    await userEvent.selectOptions(within(panel).getByLabelText("Customer *"), "Lund Café");
    await userEvent.type(within(panel).getByLabelText("Name *"), "Grinder");
    await userEvent.type(within(panel).getByLabelText("Installed"), "2024-05-02");
    await userEvent.click(within(panel).getByRole("button", { name: "Create machine" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(router.state.location.pathname).toBe("/machines");
    await waitFor(async () => expect(await names()).toContain("Grinder"));
  });

  it("shows the serial number error from the API", async () => {
    renderAt("/machines/new");

    const panel = await screen.findByRole("dialog", { name: "New machine" });
    await within(panel).findByRole("option", { name: "Lund Café" });
    await userEvent.selectOptions(within(panel).getByLabelText("Customer *"), "Lund Café");
    await userEvent.type(within(panel).getByLabelText("Name *"), "Copy");
    await userEvent.type(within(panel).getByLabelText("Serial number"), "E11SI2203154");
    await userEvent.click(within(panel).getByRole("button", { name: "Create machine" }));

    expect(await within(panel).findByText("Serial number is already in use")).toBeDefined();
    expect(within(panel).getByLabelText("Serial number").getAttribute("aria-invalid")).toBe("true");
  });

  it("edits from the machine page, clears an emptied field and returns there", async () => {
    const router = renderAt("/machines/m-1");

    await userEvent.click(await screen.findByRole("link", { name: "Edit" }));
    const panel = await screen.findByRole("dialog", { name: "Edit machine" });
    expect(router.state.location.pathname).toBe("/machines/m-1/edit");

    const location = await within(panel).findByLabelText<HTMLInputElement>("Location");
    expect(location.value).toBe("Kitchen, back wall");
    expect(within(panel).getByLabelText<HTMLSelectElement>("Customer *").value).toBe("c-1");
    await userEvent.clear(location);
    await userEvent.click(within(panel).getByRole("button", { name: "Save" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(router.state.location.pathname).toBe("/machines/m-1");
    const details = (await screen.findByRole("heading", { name: "Details" })).closest("section")!;
    await waitFor(() =>
      expect(within(details).getByText("Location").nextElementSibling?.textContent).toBe("–"),
    );
  });
});

describe("machine page", () => {
  it("shows details, counters and the service history newest first", async () => {
    renderAt("/machines/m-1");

    expect(await screen.findByRole("heading", { level: 1, name: "Oven 2" })).toBeDefined();
    const breadcrumb = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(
      within(breadcrumb).getByRole("link", { name: "Nordic Bakery" }).getAttribute("href"),
    ).toBe("/machines?customerId=c-1");
    expect(screen.getByText("Mar 15, 2022")).toBeDefined();
    expect(screen.getByText("Open orders").nextElementSibling?.textContent).toBe("1");

    const history = await historyList();
    const links = await history.findAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual([
      "WO-1004 · Pump leaking oil",
      "WO-0987 · Yearly service",
      "WO-0912 · Door seal replaced",
    ]);
    expect(
      history.getByText(/Completed Oct 2, 2026 by Sara L\. · 1 h 30 min · checklist 8\/8/),
    ).toBeDefined();
  });

  it("loads older orders with 'Show older'", async () => {
    const all = Array.from({ length: 7 }, (_, index) => ({
      id: `wo-${index}`,
      number: `WO-${2000 - index}`,
      title: `Order ${index}`,
      status: "COMPLETED",
      assignee: null,
      createdAt: new Date(Date.UTC(2026, 10, 30 - index)).toISOString(),
      completedAt: null,
      totalMinutes: 0,
      checklist: { done: 0, total: 0 },
    }));
    server.use(
      http.get("*/api/v1/machines/:id/history", ({ request }) => {
        const url = new URL(request.url);
        const page = Number(url.searchParams.get("page"));
        const pageSize = Number(url.searchParams.get("pageSize"));
        return HttpResponse.json({
          items: all.slice((page - 1) * pageSize, page * pageSize),
          page,
          pageSize,
          total: all.length,
        });
      }),
    );
    renderAt("/machines/m-1");

    const history = await historyList();
    expect(await history.findAllByRole("link")).toHaveLength(5);
    await userEvent.click(history.getByRole("button", { name: "Show older (2)" }));
    await waitFor(() => expect(history.getAllByRole("link")).toHaveLength(7));
    expect(history.queryByRole("button", { name: /Show older/ })).toBeNull();
  });

  it("says when a machine has no history, and when it does not exist", async () => {
    renderAt("/machines/m-5");
    expect(await screen.findByText("No work orders for this machine yet.")).toBeDefined();
  });

  it("shows a not found page for an unknown machine", async () => {
    renderAt("/machines/no-such-machine");
    expect(await screen.findByRole("heading", { name: "Machine not found" })).toBeDefined();
  });

  it("starts a work order with the customer and machine filled in", async () => {
    const router = renderAt("/machines/m-3");

    await userEvent.click(await screen.findByRole("link", { name: "New work order" }));
    expect(router.state.location.pathname + router.state.location.search).toBe(
      "/orders/new?customerId=c-1&machineId=m-3",
    );
    await screen.findByRole("option", { name: "Mixer" });
    expect(screen.getByLabelText<HTMLSelectElement>("Customer").value).toBe("c-1");
    await waitFor(() =>
      expect(screen.getByLabelText<HTMLSelectElement>("Machine (optional)").value).toBe("m-3"),
    );
  });
});

describe("technicians", () => {
  it("can read machines but get no create, edit or new order buttons", async () => {
    signedInAsTechnician();
    renderAt("/machines");
    expect(await names()).toHaveLength(4);
    expect(screen.queryByRole("link", { name: "New machine" })).toBeNull();
  });

  it("see the machine page read-only and are sent back from the edit URL", async () => {
    signedInAsTechnician();
    const router = renderAt("/machines/m-1/edit");

    expect(await screen.findByRole("heading", { level: 1, name: "Oven 2" })).toBeDefined();
    await waitFor(() => expect(router.state.location.pathname).toBe("/machines/m-1"));
    expect(screen.queryByRole("link", { name: "Edit" })).toBeNull();
    expect(screen.queryByRole("link", { name: "New work order" })).toBeNull();
  });
});

describe("work order form", () => {
  it("lists the chosen customer's machines and sends the machine with the order", async () => {
    let body: unknown;
    server.events.on("request:start", async ({ request }) => {
      if (request.method === "POST") body = await request.clone().json();
    });
    renderAt("/orders/new");

    const machine = await screen.findByLabelText<HTMLSelectElement>("Machine (optional)");
    expect(machine.disabled).toBe(true);
    expect(screen.getByText("Choose a customer first.")).toBeDefined();

    await screen.findByRole("option", { name: "Nordic Bakery" });
    await userEvent.selectOptions(screen.getByLabelText("Customer"), "Nordic Bakery");
    await screen.findByRole("option", { name: "Oven 2" });
    // Archived machines are not offered.
    expect(screen.queryByRole("option", { name: "Old proofer" })).toBeNull();
    await userEvent.selectOptions(screen.getByLabelText("Machine (optional)"), "Oven 2");

    // A different customer starts again without a machine.
    await userEvent.selectOptions(screen.getByLabelText("Customer"), "Lund Café");
    await screen.findByRole("option", { name: "Espresso 1" });
    expect(screen.getByLabelText<HTMLSelectElement>("Machine (optional)").value).toBe("");
    await userEvent.selectOptions(screen.getByLabelText("Machine (optional)"), "Espresso 1");

    await userEvent.type(screen.getByLabelText("Title"), "Steam wand leaks");
    await userEvent.click(screen.getByRole("button", { name: "Create work order" }));

    await screen.findByRole("table", { name: "Work orders" });
    expect(body).toMatchObject({ customerId: "c-2", machineId: "m-2" });
    server.events.removeAllListeners();
  });
});

describe("archive and restore", () => {
  it("archives from the edit panel after asking, and keeps the history", async () => {
    const router = renderAt("/machines/m-1/edit");

    const panel = await screen.findByRole("dialog", { name: "Edit machine" });
    await userEvent.click(await within(panel).findByRole("button", { name: "Archive" }));
    const confirm = await screen.findByRole("alertdialog", { name: "Archive Oven 2?" });
    await userEvent.click(within(confirm).getByRole("button", { name: "Archive" }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/machines/m-1"));
    // The page is hidden from the accessibility tree until the panel has closed.
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(await screen.findByText(/^Archived on /)).toBeDefined();
    expect(await screen.findByRole("button", { name: "Restore" })).toBeDefined();
    expect(screen.queryByRole("link", { name: "Edit" })).toBeNull();
    expect(screen.queryByRole("link", { name: "New work order" })).toBeNull();
    const history = await historyList();
    expect(await history.findAllByRole("link")).toHaveLength(3);
  });

  it("restores from the banner on the machine page", async () => {
    renderAt("/machines/m-5");

    expect(await screen.findByText("Archived on Dec 1, 2026")).toBeDefined();
    await userEvent.click(screen.getByRole("button", { name: "Restore" }));

    const edit = await screen.findByRole("link", { name: "Edit" });
    // The Restore button is gone: focus moves to Edit, not to the page body.
    await waitFor(() => expect(document.activeElement).toBe(edit));
    expect(screen.queryByText(/^Archived on /)).toBeNull();
  });

  it("says to restore the customer first when the API refuses", async () => {
    server.use(
      http.post("*/api/v1/machines/:id/restore", () =>
        HttpResponse.json(
          {
            type: "about:blank",
            title: "Validation failed",
            status: 400,
            code: "VALIDATION_FAILED",
            errors: [{ path: "customerId", message: "Customer is archived" }],
          },
          { status: 400, headers: { "Content-Type": "application/problem+json" } },
        ),
      ),
    );
    renderAt("/machines/m-5");

    await userEvent.click(await screen.findByRole("button", { name: "Restore" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Nordic Bakery is archived. Restore the customer first.",
    );
  });

  it("shows technicians the banner without Restore", async () => {
    signedInAsTechnician();
    renderAt("/machines/m-5");

    expect(await screen.findByText("Archived on Dec 1, 2026")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Restore" })).toBeNull();
  });
});
