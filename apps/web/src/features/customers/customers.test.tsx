import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { renderAt, startMockServer } from "@/features/work-orders/test-utils";
import { me } from "@/mocks/data";

const server = startMockServer();

// jsdom ignores media queries, so the table and the mobile cards are both rendered: read the table.
const tableRows = async () => {
  const table = await screen.findByRole("table", { name: "Customers" });
  return within(table).getAllByRole<HTMLTableRowElement>("row").slice(1);
};
const names = async () => (await tableRows()).map((row) => row.cells[0]?.textContent);

const signedInAs = (role: "technician") =>
  server.use(http.get("*/api/v1/me", () => HttpResponse.json({ ...me, role })));

describe("customer list", () => {
  it("lists active customers by name and hides archived ones", async () => {
    renderAt("/customers");

    expect(await names()).toEqual(["Berg Hotel", "Lund Café", "Nordic Bakery"]);
    expect(screen.getByText("Showing 1–3 of 3")).toBeDefined();
  });

  it("keeps search and 'Show archived' in the URL", async () => {
    const router = renderAt("/customers");
    await tableRows();

    await userEvent.type(screen.getByLabelText("Search customers"), "lund{Enter}");
    expect(router.state.location.search).toBe("?q=lund");
    await waitFor(async () => expect(await names()).toEqual(["Lund Café"]));

    await userEvent.clear(screen.getByLabelText("Search customers"));
    await userEvent.type(screen.getByLabelText("Search customers"), "{Enter}");
    await userEvent.click(screen.getByLabelText("Show archived"));
    expect(router.state.location.search).toBe("?includeArchived=true");
    await waitFor(async () => expect(await tableRows()).toHaveLength(4));
    expect(screen.getAllByText("Archived").length).toBeGreaterThan(0);
  });

  it("reads filters from the URL, so a shared link shows the same list", async () => {
    renderAt("/customers?q=mill&includeArchived=true");

    expect(await names()).toEqual(["Old Mill ABArchived"]);
    expect(screen.getByLabelText<HTMLInputElement>("Show archived").checked).toBe(true);
    expect(screen.getByLabelText<HTMLInputElement>("Search customers").value).toBe("mill");
  });

  it("offers to clear a search that matches nothing", async () => {
    const router = renderAt("/customers?q=nothing-like-this");

    await userEvent.click(await screen.findByRole("button", { name: "Clear search" }));
    expect(router.state.location.search).toBe("");
    expect(await tableRows()).toHaveLength(3);
  });

  it("shows an empty state with a create button when there are no customers", async () => {
    server.use(
      http.get("*/api/v1/customers", () =>
        HttpResponse.json({ items: [], page: 1, pageSize: 20, total: 0 }),
      ),
    );
    renderAt("/customers");

    expect(await screen.findByText("No customers yet")).toBeDefined();
    expect(screen.getAllByRole("link", { name: "New customer" }).length).toBeGreaterThan(1);
  });

  it("offers a retry when the list cannot be loaded", async () => {
    let calls = 0;
    server.use(
      http.get("*/api/v1/customers", () => {
        calls += 1;
        return calls <= 3 ? new HttpResponse(null, { status: 500 }) : undefined;
      }),
    );
    renderAt("/customers");

    const retry = await screen.findByRole("button", { name: "Try again" }, { timeout: 5000 });
    await userEvent.click(retry);
    expect(await tableRows()).toHaveLength(3);
  });
});

describe("create and edit panel", () => {
  it("validates per field, focuses the first error, then creates the customer", async () => {
    const router = renderAt("/customers?q=a");
    await tableRows();

    await userEvent.click(screen.getAllByRole("link", { name: "New customer" })[0]!);
    const panel = await screen.findByRole("dialog", { name: "New customer" });
    expect(router.state.location.pathname).toBe("/customers/new");

    await userEvent.type(within(panel).getByLabelText("Contact email"), "not-an-email");
    await userEvent.click(within(panel).getByRole("button", { name: "Create customer" }));
    expect(await within(panel).findByText("Name is required")).toBeDefined();
    expect(within(panel).getByText("Invalid email address")).toBeDefined();
    await waitFor(() =>
      expect(document.activeElement).toBe(within(panel).getByLabelText("Name *")),
    );

    await userEvent.type(within(panel).getByLabelText("Name *"), "Alpha Laundry");
    await userEvent.clear(within(panel).getByLabelText("Contact email"));
    await userEvent.click(within(panel).getByRole("button", { name: "Create customer" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    // Back on the list with the same search, and the list was refetched.
    expect(router.state.location.pathname + router.state.location.search).toBe("/customers?q=a");
    await waitFor(async () => expect(await names()).toContain("Alpha Laundry"));
  });

  it("shows field errors from the API", async () => {
    server.use(
      http.post("*/api/v1/customers", () =>
        HttpResponse.json(
          {
            type: "about:blank",
            title: "Validation failed",
            status: 400,
            code: "VALIDATION_FAILED",
            errors: [{ path: "orgNumber", message: "Org number is already in use" }],
          },
          { status: 400, headers: { "Content-Type": "application/problem+json" } },
        ),
      ),
    );
    renderAt("/customers/new");

    const panel = await screen.findByRole("dialog", { name: "New customer" });
    await userEvent.type(within(panel).getByLabelText("Name *"), "Copy Cat AB");
    await userEvent.click(within(panel).getByRole("button", { name: "Create customer" }));

    expect(await within(panel).findByText("Org number is already in use")).toBeDefined();
    expect(within(panel).getByLabelText("Org number").getAttribute("aria-invalid")).toBe("true");
  });

  it("opens a row in the panel, saves changes and clears an emptied field", async () => {
    const router = renderAt("/customers");
    await tableRows();

    await userEvent.click(screen.getAllByRole("link", { name: "Nordic Bakery" })[0]!);
    const panel = await screen.findByRole("dialog", { name: "Edit customer" });
    expect(router.state.location.pathname).toBe("/customers/c-1/edit");

    const email = await within(panel).findByLabelText<HTMLInputElement>("Contact email");
    expect(email.value).toBe("info@nordicbakery.test");
    await userEvent.clear(email);
    await userEvent.clear(within(panel).getByLabelText("Name *"));
    await userEvent.type(within(panel).getByLabelText("Name *"), "Nordic Bakery Group");
    await userEvent.click(within(panel).getByRole("button", { name: "Save" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const row = await waitFor(async () => {
      const match = (await tableRows()).find((r) => r.textContent?.includes("Nordic Bakery Group"));
      expect(match).toBeDefined();
      return match!;
    });
    expect(row.cells[2]?.textContent).toBe("–");
  });

  it("closes with Escape and keeps the list's search params", async () => {
    const router = renderAt("/customers/c-2/edit?q=lund");

    await screen.findByRole("dialog", { name: "Edit customer" });
    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(router.state.location.pathname + router.state.location.search).toBe("/customers?q=lund");
  });

  it("says so when the customer does not exist", async () => {
    renderAt("/customers/no-such-id/edit");

    const panel = await screen.findByRole("dialog", { name: "Edit customer" });
    expect(await within(panel).findByText("This customer does not exist.")).toBeDefined();
  });
});

describe("technicians", () => {
  it("can read the list, but cannot create or open customers", async () => {
    signedInAs("technician");
    renderAt("/customers");

    expect(await names()).toEqual(["Berg Hotel", "Lund Café", "Nordic Bakery"]);
    expect(screen.queryByRole("link", { name: "New customer" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Nordic Bakery" })).toBeNull();
  });

  it("are sent back to the list from a typed panel URL", async () => {
    signedInAs("technician");
    const router = renderAt("/customers/new");

    await tableRows();
    expect(router.state.location.pathname).toBe("/customers");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("archive and restore", () => {
  it("asks first, then archives the customer and hides it from the list", async () => {
    const router = renderAt("/customers/c-1/edit");

    const panel = await screen.findByRole("dialog", { name: "Edit customer" });
    await userEvent.click(await within(panel).findByRole("button", { name: "Archive" }));
    const confirm = await screen.findByRole("alertdialog", { name: "Archive Nordic Bakery?" });
    expect(within(confirm).getByText(/work orders and machines are kept/)).toBeDefined();

    // Cancel leaves everything as it was.
    await userEvent.click(within(confirm).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());

    await userEvent.click(within(panel).getByRole("button", { name: "Archive" }));
    const again = await screen.findByRole("alertdialog");
    await userEvent.click(within(again).getByRole("button", { name: "Archive" }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/customers"));
    await waitFor(async () => expect(await names()).toEqual(["Berg Hotel", "Lund Café"]));
  });

  it("restores an archived customer from the panel", async () => {
    renderAt("/customers/c-4/edit?includeArchived=true");

    const panel = await screen.findByRole("dialog", { name: "Edit customer" });
    expect(await within(panel).findByText(/Archived on Dec 1, 2026/)).toBeDefined();
    expect(within(panel).queryByRole("button", { name: "Archive" })).toBeNull();
    await userEvent.click(within(panel).getByRole("button", { name: "Restore" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const oldMill = (await tableRows()).find((row) => row.textContent?.includes("Old Mill AB"));
    await waitFor(() => expect(oldMill?.textContent).not.toContain("Archived"));
  });

  it("shows an error in the panel when archiving fails", async () => {
    server.use(
      http.post("*/api/v1/customers/:id/archive", () => new HttpResponse(null, { status: 500 })),
    );
    renderAt("/customers/c-1/edit");

    const panel = await screen.findByRole("dialog", { name: "Edit customer" });
    await userEvent.click(await within(panel).findByRole("button", { name: "Archive" }));
    await userEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Archive" }),
    );

    expect(
      await within(panel).findByText("The customer could not be archived. Please try again."),
    ).toBeDefined();
  });
});
