import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { renderAt, startMockServer } from "./test-utils";

const server = startMockServer();

// jsdom ignores media queries, so the table and the mobile cards are both rendered: read the table.
const tableRows = async () => {
  const table = await screen.findByRole("table", { name: "Work orders" });
  return within(table).getAllByRole("row").slice(1);
};

describe("work order list", () => {
  it("lists orders newest first with status text and assignee", async () => {
    renderAt("/orders");

    const rows = await tableRows();
    expect(rows).toHaveLength(4);
    expect(rows[0]?.textContent).toContain("WO-1004");
    expect(within(rows[0]!).getByText("New")).toBeDefined();
    expect(within(rows[0]!).getByText("Unassigned")).toBeDefined();
    // Only high and urgent orders carry a priority flag.
    expect(within(rows[0]!).getByText("High")).toBeDefined();
    expect(within(rows[1]!).queryByText(/High|Urgent/)).toBeNull();
    expect(screen.getByText("Showing 1–4 of 4")).toBeDefined();
  });

  it("keeps status and sort in the URL", async () => {
    const router = renderAt("/orders");
    await tableRows();

    await userEvent.click(
      within(screen.getByRole("navigation", { name: "Status" })).getByRole("link", {
        name: "In progress",
      }),
    );
    expect(router.state.location.search).toBe("?status=IN_PROGRESS");
    expect(await tableRows()).toHaveLength(1);

    await userEvent.selectOptions(screen.getByLabelText("Sort"), "number");
    expect(router.state.location.search).toBe("?status=IN_PROGRESS&sort=number");
  });

  it("filters by technician", async () => {
    const router = renderAt("/orders");
    await tableRows();

    await screen.findByRole("option", { name: "Ali K." });
    await userEvent.selectOptions(screen.getByLabelText("Assignee"), "Ali K.");
    expect(router.state.location.search).toBe("?assigneeId=u-ali");
    const rows = await tableRows();
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => row.textContent?.includes("Ali K."))).toBe(true);
  });

  it("reads filters from the URL, so a shared link shows the same list", async () => {
    renderAt("/orders?sort=number");

    const rows = await tableRows();
    expect(rows[0]?.textContent).toContain("WO-1001");
    expect(screen.getByLabelText<HTMLSelectElement>("Sort").value).toBe("number");
  });

  it("searches on submit and offers to clear filters when nothing matches", async () => {
    const router = renderAt("/orders");
    await tableRows();

    await userEvent.type(screen.getByLabelText("Search work orders"), "no such order{Enter}");
    expect(router.state.location.search).toBe("?q=no+such+order");
    expect(await screen.findByText("No work orders match your filters")).toBeDefined();

    await userEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(router.state.location.search).toBe("");
    expect(await tableRows()).toHaveLength(4);
  });

  it("shows an empty state with a create button when there are no orders", async () => {
    server.use(
      http.get("*/api/v1/work-orders", () =>
        HttpResponse.json({ items: [], page: 1, pageSize: 20, total: 0 }),
      ),
    );
    renderAt("/orders");

    expect(await screen.findByText("No work orders yet")).toBeDefined();
    expect(screen.getAllByRole("link", { name: "New work order" }).length).toBeGreaterThan(1);
  });

  it("offers a retry when the list cannot be loaded", async () => {
    let calls = 0;
    server.use(
      http.get("*/api/v1/work-orders", () => {
        calls += 1;
        return calls <= 3 ? new HttpResponse(null, { status: 500 }) : undefined;
      }),
    );
    renderAt("/orders");

    const retry = await screen.findByRole("button", { name: "Try again" }, { timeout: 5000 });
    await userEvent.click(retry);
    expect(await tableRows()).toHaveLength(4);
  });
});
